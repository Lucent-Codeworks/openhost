import { getServiceContainer } from "../docker/utils";
import { execInContainer } from "./container-exec";
import {
	bytesToString,
	escapeBytes,
	fromBytes,
	parseQuotedJson,
	quoteBytes,
	RedisArgsError,
	type RedisText,
	splitArgs,
	toBytes,
} from "./redis-args";
import { DatabaseEditorError } from "./types";

export class RedisEditorError extends DatabaseEditorError {}

export type RedisTarget = {
	appName: string;
	serverId?: string | null;
	password: string;
	db: number;
};

type Arg = Uint8Array | string | number;

type Reply =
	| { error: string }
	| { value: unknown }
	| { raw: string }
	| { missing: true };

const encoder = new TextEncoder();

const quote = (arg: Arg) =>
	quoteBytes(
		typeof arg === "string" || typeof arg === "number"
			? encoder.encode(String(arg))
			: arg,
	);

const parseReply = (line: string): Reply => {
	try {
		if (line.startsWith("error:")) {
			return { error: str(parseQuotedJson(line.slice(6))) };
		}
		return { value: parseQuotedJson(line) };
	} catch {
		return { raw: line };
	}
};

const cliArgs = (extra: string[]) => [
	"sh",
	"-c",
	// Valkey images name the client valkey-cli.
	'if command -v redis-cli >/dev/null 2>&1; then exec redis-cli "$@"; elif command -v valkey-cli >/dev/null 2>&1; then exec valkey-cli "$@"; else echo "openhost: no redis-cli" >&2; exit 127; fi',
	"redis-cli",
	...extra,
];

const container = async (target: RedisTarget) => {
	const found = await getServiceContainer(target.appName, target.serverId);
	if (!found) {
		throw new RedisEditorError(
			"The database isn't running. Start or deploy it to use the editor.",
		);
	}
	return found;
};

const preamble = (target: RedisTarget) =>
	[
		target.password ? `AUTH ${quote(target.password)}` : null,
		`SELECT ${target.db}`,
	].filter((line): line is string => line !== null);

const checkPreamble = (replies: Reply[], target: RedisTarget) => {
	for (const reply of replies.slice(0, preamble(target).length)) {
		if ("error" in reply) {
			if (/out of range/i.test(reply.error)) {
				throw new RedisEditorError(
					`Database ${target.db} doesn't exist on this server.`,
				);
			}
			throw new RedisEditorError(`Couldn't sign in: ${reply.error}`);
		}
	}
};

/**
 * Sends commands through redis-cli on stdin, so the password never shows in a
 * process list, and reads one `--quoted-json` reply per command. Commands
 * whose replies redis-cli prints as plain text (INFO, CLIENT LIST) must come
 * last; everything after the other replies is returned as their text.
 */
const send = async (
	target: RedisTarget,
	commands: Arg[][],
	{ timeoutMs = 30_000 }: { timeoutMs?: number } = {},
): Promise<Reply[]> => {
	const found = await container(target);
	const lines = [
		...preamble(target),
		...commands.map((args) => args.map(quote).join(" ")),
	];
	const result = await execInContainer({
		serverId: target.serverId,
		containerId: found.Id,
		args: cliArgs(["--quoted-json", "--no-auth-warning"]),
		input: `${lines.join("\n")}\n`,
		timeoutMs,
	});
	if (result.exitCode === 127 || /no redis-cli/.test(result.stderr)) {
		throw new RedisEditorError(
			"This image has no redis-cli, which the editor needs.",
		);
	}
	if (result.truncated) {
		throw new RedisEditorError(
			"The reply was too large to show. Ask for fewer items.",
		);
	}

	const out = result.stdout.replace(/\n$/, "").split("\n");
	const replies: Reply[] = [];
	for (let i = 0; i < lines.length; i++) {
		if (i >= out.length) {
			replies.push({ missing: true });
			continue;
		}
		const reply = parseReply(out[i] as string);
		if ("raw" in reply) {
			replies.push({ raw: out.slice(i).join("\n") });
			break;
		}
		replies.push(reply);
	}
	checkPreamble(replies, target);
	const own = replies.slice(preamble(target).length);
	if (own.some((r) => "missing" in r) && result.exitCode !== 0) {
		const message = result.stderr
			.split("\n")
			.filter((l) => l.trim() && !/HELLO 3 failed/.test(l))
			.join("\n");
		throw new RedisEditorError(
			message || "redis-cli stopped before answering.",
		);
	}
	return own;
};

const replyValue = (reply: Reply | undefined) => {
	if (!reply || "missing" in reply) {
		throw new RedisEditorError("redis-cli stopped before answering.");
	}
	if ("error" in reply) throw new RedisEditorError(reply.error);
	if ("raw" in reply) return reply.raw;
	return reply.value;
};

const str = (value: unknown) =>
	value instanceof Uint8Array ? bytesToString(value) : String(value ?? "");

const num = (value: unknown) => {
	const n = Number(value instanceof Uint8Array ? bytesToString(value) : value);
	return Number.isFinite(n) ? n : 0;
};

const text = (value: unknown): RedisText =>
	value instanceof Uint8Array ? fromBytes(value) : { v: String(value ?? "") };

// Read-only scripts declare no-writes so they still run when the server is
// over maxmemory. Redis 6 doesn't know the flag, so those retry without it.
const READ_FLAG = "#!lua flags=no-writes\n";

const evalScript = async (
	target: RedisTarget,
	script: string,
	keys: Arg[],
	args: Arg[],
	{ readOnly = false }: { readOnly?: boolean } = {},
) => {
	const call = (source: string) =>
		send(target, [["EVAL", source, keys.length, ...keys, ...args]]);
	let [reply] = await call(readOnly ? READ_FLAG + script : script);
	if (
		readOnly &&
		reply &&
		"error" in reply &&
		/near '#'|unexpected symbol/i.test(reply.error)
	) {
		[reply] = await call(script);
	}
	return replyValue(reply);
};

export type RedisKeyspace = { db: number; keys: number; expires: number };

export type RedisInfoSection = { name: string; entries: [string, string][] };

export type RedisOverview = {
	version: string;
	server: string;
	mode: string;
	role: string;
	databases: number;
	keyspace: RedisKeyspace[];
	usedMemory: number;
	maxMemory: number;
	modules: string[];
	sections: RedisInfoSection[];
};

const parseInfo = (raw: string): RedisInfoSection[] => {
	const sections: RedisInfoSection[] = [];
	for (const line of raw.split(/\r?\n/)) {
		if (line.startsWith("# ")) {
			sections.push({ name: line.slice(2).trim(), entries: [] });
			continue;
		}
		const at = line.indexOf(":");
		if (at <= 0) continue;
		if (sections.length === 0) sections.push({ name: "Info", entries: [] });
		sections[sections.length - 1]?.entries.push([
			line.slice(0, at),
			line.slice(at + 1).trim(),
		]);
	}
	return sections;
};

const INFO_SCRIPT = `
local ok, info = pcall(redis.call, 'INFO', 'everything')
if not ok then info = redis.call('INFO') end
return info
`;

export const getRedisOverview = async (
	target: RedisTarget,
): Promise<RedisOverview> => {
	const [info, config] = await Promise.all([
		evalScript(target, INFO_SCRIPT, [], [], { readOnly: true }),
		send(target, [["CONFIG", "GET", "databases"]]),
	]);
	const sections = parseInfo(str(info));
	const field = (name: string) => {
		for (const section of sections) {
			const hit = section.entries.find(([k]) => k === name);
			if (hit) return hit[1];
		}
		return "";
	};

	let databases = 16;
	const configValue =
		config[0] && "value" in config[0] ? config[0].value : null;
	if (Array.isArray(configValue)) databases = num(configValue[1]) || 16;
	else if (configValue && typeof configValue === "object") {
		databases = num((configValue as Record<string, unknown>).databases) || 16;
	}

	const keyspace: RedisKeyspace[] = [];
	for (const section of sections) {
		if (section.name.toLowerCase() !== "keyspace") continue;
		for (const [name, value] of section.entries) {
			const db = /^db(\d+)$/.exec(name);
			if (!db) continue;
			const stats = Object.fromEntries(
				value.split(",").map((pair) => pair.split("=") as [string, string]),
			);
			keyspace.push({
				db: Number(db[1]),
				keys: num(stats.keys),
				expires: num(stats.expires),
			});
		}
	}

	const modules =
		sections
			.find((s) => s.name.toLowerCase() === "modules")
			?.entries.map(([, v]) => /name=([^,]+)/.exec(v)?.[1] ?? v) ?? [];

	return {
		version: field("redis_version") || field("valkey_version"),
		server:
			field("server_name") || (field("valkey_version") ? "valkey" : "redis"),
		mode: field("redis_mode") || field("server_mode") || "standalone",
		role: field("role"),
		databases,
		keyspace,
		usedMemory: num(field("used_memory")),
		maxMemory: num(field("maxmemory")),
		modules,
		sections,
	};
};

export type RedisSlowlogEntry = {
	id: number;
	at: number;
	durationUs: number;
	command: string;
	client: string;
};

export type RedisServerDetails = {
	config: [string, string][];
	slowlog: RedisSlowlogEntry[];
	clients: Record<string, string>[];
};

export const getRedisServerDetails = async (
	target: RedisTarget,
): Promise<RedisServerDetails> => {
	const [config, slowlog, clients] = await send(target, [
		["CONFIG", "GET", "*"],
		["SLOWLOG", "GET", 50],
		["CLIENT", "LIST"],
	]);

	const configValue = config && "value" in config ? config.value : [];
	let pairs: [string, string][] = [];
	if (Array.isArray(configValue)) {
		for (let i = 0; i + 1 < configValue.length; i += 2) {
			pairs.push([str(configValue[i]), str(configValue[i + 1])]);
		}
	} else if (configValue && typeof configValue === "object") {
		pairs = Object.entries(configValue).map(([k, v]) => [k, str(v)]);
	}
	pairs.sort((a, b) => a[0].localeCompare(b[0]));

	const slowValue = slowlog && "value" in slowlog ? slowlog.value : [];
	const entries = Array.isArray(slowValue)
		? slowValue.map((entry) => {
				const e = Array.isArray(entry) ? entry : [];
				const args = Array.isArray(e[3]) ? e[3] : [];
				return {
					id: num(e[0]),
					at: num(e[1]) * 1000,
					durationUs: num(e[2]),
					command: args
						.map((a: unknown) =>
							a instanceof Uint8Array ? escapeBytes(a) : String(a),
						)
						.join(" "),
					client: str(e[4]),
				};
			})
		: [];

	const clientText =
		clients && "raw" in clients
			? clients.raw
			: clients && "value" in clients
				? str(clients.value)
				: "";
	const clientRows = clientText
		.split(/\r?\n/)
		.filter((l) => l.trim())
		.map((line) =>
			Object.fromEntries(
				line.split(" ").map((pair) => {
					const at = pair.indexOf("=");
					return [pair.slice(0, at), pair.slice(at + 1)];
				}),
			),
		);

	return { config: pairs, slowlog: entries, clients: clientRows };
};

export type RedisKeySummary = {
	key: RedisText;
	type: string;
	/** Milliseconds left, -1 without an expiry. */
	ttl: number;
	/** Items or bytes, depending on the type; -1 for module types. */
	length: number;
};

export type RedisKeysResult = {
	keys: RedisKeySummary[];
	/** "0" once the whole keyspace has been scanned. */
	cursor: string;
	scanned: number;
};

const LENGTH_LUA = `
local function len(k, t)
	if t == 'string' then return redis.call('STRLEN', k)
	elseif t == 'hash' then return redis.call('HLEN', k)
	elseif t == 'list' then return redis.call('LLEN', k)
	elseif t == 'set' then return redis.call('SCARD', k)
	elseif t == 'zset' then return redis.call('ZCARD', k)
	elseif t == 'stream' then return redis.call('XLEN', k)
	end
	return -1
end
`;

// SCAN can return few or no keys per call on a sparse match, so this keeps
// scanning until it has a page or has looked at `budget` slots.
const SCAN_SCRIPT = `${LENGTH_LUA}
local cursor, pattern, want, kind, budget = ARGV[1], ARGV[2], tonumber(ARGV[3]), ARGV[4], tonumber(ARGV[5])
local out, scanned = {}, 0
repeat
	local r
	if kind == '' then
		r = redis.call('SCAN', cursor, 'MATCH', pattern, 'COUNT', 500)
	else
		r = redis.call('SCAN', cursor, 'MATCH', pattern, 'COUNT', 500, 'TYPE', kind)
	end
	cursor = r[1]
	for _, k in ipairs(r[2]) do
		local t = redis.call('TYPE', k).ok
		out[#out + 1] = { k, t, redis.call('PTTL', k), len(k, t) }
	end
	scanned = scanned + 500
until cursor == '0' or #out >= want or scanned >= budget
return { cursor, out, scanned }
`;

export const scanRedisKeys = async (
	target: RedisTarget,
	{
		cursor,
		pattern,
		type,
		count,
	}: { cursor: string; pattern: string; type: string; count: number },
): Promise<RedisKeysResult> => {
	const value = (await evalScript(
		target,
		SCAN_SCRIPT,
		[],
		[cursor, pattern || "*", count, type, 20_000],
		{ readOnly: true },
	)) as unknown[];
	const rows = Array.isArray(value[1]) ? (value[1] as unknown[][]) : [];
	return {
		cursor: str(value[0]),
		scanned: num(value[2]),
		keys: rows.map((row) => ({
			key: text(row[0]),
			type: str(row[1]),
			ttl: num(row[2]),
			length: num(row[3]),
		})),
	};
};

export type RedisKeyValue =
	| { kind: "missing" }
	| { kind: "string"; value: RedisText; truncated: boolean }
	| {
			kind: "json";
			value: string /** As stored, for detecting changes. */;
			raw: string;
	  }
	| {
			kind: "hash";
			entries: { field: RedisText; value: RedisText }[];
			cursor: string;
	  }
	| { kind: "set"; members: RedisText[]; cursor: string }
	| { kind: "list"; items: RedisText[]; offset: number }
	| {
			kind: "zset";
			entries: { member: RedisText; score: string }[];
			offset: number;
	  }
	| {
			kind: "stream";
			entries: { id: string; fields: [RedisText, RedisText][] }[];
			/** The id to continue from (exclusive), or null at the start. */
			next: string | null;
	  }
	| { kind: "other" };

export type RedisKeyDetail = {
	key: RedisText;
	type: string;
	ttl: number;
	length: number;
	encoding: string | null;
	memory: number | null;
	value: RedisKeyValue;
};

/** Strings past this size are shown cut short and can't be edited in place. */
export const STRING_PREVIEW_BYTES = 1024 * 1024;

const KEY_SCRIPT = `${LENGTH_LUA}
local k = KEYS[1]
local t = redis.call('TYPE', k).ok
if t == 'none' then return { 'none' } end
local cursor, offset, limit, match = ARGV[1], tonumber(ARGV[2]), tonumber(ARGV[3]), ARGV[4]
local ok, enc = pcall(redis.call, 'OBJECT', 'ENCODING', k)
local okm, mem = pcall(redis.call, 'MEMORY', 'USAGE', k)
local head = { t, redis.call('PTTL', k), len(k, t), ok and enc or false, okm and mem or false }
local body
if t == 'string' then
	body = { redis.call('GETRANGE', k, 0, tonumber(ARGV[5]) - 1) }
elseif t == 'ReJSON-RL' then
	body = { redis.call('JSON.GET', k, '$') }
elseif t == 'hash' or t == 'set' then
	local cmd = t == 'hash' and 'HSCAN' or 'SSCAN'
	local items, rounds = {}, 0
	repeat
		local r = redis.call(cmd, k, cursor, 'MATCH', match, 'COUNT', 1000)
		cursor = r[1]
		for _, v in ipairs(r[2]) do items[#items + 1] = v end
		rounds = rounds + 1
	until cursor == '0' or #items >= limit * (t == 'hash' and 2 or 1) or rounds >= 200
	body = { cursor, items }
elseif t == 'list' then
	body = { redis.call('LRANGE', k, offset, offset + limit - 1) }
elseif t == 'zset' then
	body = { redis.call('ZRANGE', k, offset, offset + limit - 1, 'WITHSCORES') }
elseif t == 'stream' then
	if cursor == '' or cursor == '0' then
		body = { redis.call('XREVRANGE', k, '+', '-', 'COUNT', limit) }
	else
		body = { redis.call('XREVRANGE', k, '(' .. cursor, '-', 'COUNT', limit) }
	end
else
	body = {}
end
return { head, body }
`;

export const getRedisKey = async (
	target: RedisTarget,
	key: RedisText,
	{
		cursor,
		offset,
		limit,
		match,
	}: { cursor: string; offset: number; limit: number; match: string },
): Promise<RedisKeyDetail> => {
	const keyBytes = toBytes(key);
	const value = (await evalScript(
		target,
		KEY_SCRIPT,
		[keyBytes],
		[cursor, offset, limit, match || "*", STRING_PREVIEW_BYTES + 1],
		{ readOnly: true },
	)) as unknown[];

	if (!Array.isArray(value[0])) {
		return {
			key,
			type: "none",
			ttl: -2,
			length: 0,
			encoding: null,
			memory: null,
			value: { kind: "missing" },
		};
	}
	const [type, ttl, length, encoding, memory] = value[0] as unknown[];
	const body = (value[1] ?? []) as unknown[];
	const t = str(type);
	const detail = {
		key,
		type: t,
		ttl: num(ttl),
		length: num(length),
		encoding: encoding ? str(encoding) : null,
		memory: memory === null || memory === undefined ? null : num(memory),
	};

	const pairs = (list: unknown) => {
		const items = Array.isArray(list) ? list : [];
		const out: [unknown, unknown][] = [];
		for (let i = 0; i + 1 < items.length; i += 2)
			out.push([items[i], items[i + 1]]);
		return out;
	};

	switch (t) {
		case "string": {
			const bytes = body[0] instanceof Uint8Array ? body[0] : new Uint8Array();
			const truncated = bytes.length > STRING_PREVIEW_BYTES;
			return {
				...detail,
				value: {
					kind: "string",
					value: fromBytes(
						truncated ? bytes.slice(0, STRING_PREVIEW_BYTES) : bytes,
					),
					truncated,
				},
			};
		}
		case "ReJSON-RL": {
			const raw = str(body[0]);
			let json = raw;
			try {
				const parsed = JSON.parse(json);
				json = JSON.stringify(
					Array.isArray(parsed) && parsed.length === 1 ? parsed[0] : parsed,
					null,
					2,
				);
			} catch {}
			return { ...detail, value: { kind: "json", value: json, raw } };
		}
		case "hash":
			return {
				...detail,
				value: {
					kind: "hash",
					cursor: str(body[0]),
					entries: pairs(body[1]).map(([f, v]) => ({
						field: text(f),
						value: text(v),
					})),
				},
			};
		case "set":
			return {
				...detail,
				value: {
					kind: "set",
					cursor: str(body[0]),
					members: (Array.isArray(body[1]) ? body[1] : []).map(text),
				},
			};
		case "list":
			return {
				...detail,
				value: {
					kind: "list",
					offset,
					items: (Array.isArray(body[0]) ? body[0] : []).map(text),
				},
			};
		case "zset":
			return {
				...detail,
				value: {
					kind: "zset",
					offset,
					entries: pairs(body[0]).map(([m, s]) => ({
						member: text(m),
						score: str(s),
					})),
				},
			};
		case "stream": {
			const raw = Array.isArray(body[0]) ? (body[0] as unknown[][]) : [];
			const entries = raw.map((entry) => ({
				id: str(entry[0]),
				fields: pairs(entry[1]).map(
					([f, v]) => [text(f), text(v)] as [RedisText, RedisText],
				),
			}));
			return {
				...detail,
				value: {
					kind: "stream",
					entries,
					next:
						entries.length === limit
							? (entries[entries.length - 1]?.id ?? null)
							: null,
				},
			};
		}
		default:
			return { ...detail, value: { kind: "other" } };
	}
};

export type RedisChange =
	| { op: "set"; value: RedisText; expect: RedisText | null }
	| { op: "jsonset"; value: string; expect: string }
	| { op: "hset"; field: RedisText; value: RedisText; expect: RedisText | null }
	| { op: "hdel"; field: RedisText; expect: RedisText }
	| { op: "lset"; index: number; value: RedisText; expect: RedisText }
	| { op: "ldel"; index: number; expect: RedisText }
	| { op: "push"; side: "left" | "right"; value: RedisText }
	| { op: "sadd"; member: RedisText }
	| { op: "srem"; member: RedisText }
	| { op: "zadd"; member: RedisText; score: string; expect: string | null }
	| { op: "zrem"; member: RedisText }
	| { op: "xadd"; id: string; fields: [RedisText, RedisText][] }
	| { op: "xdel"; id: string };

const flat = (change: RedisChange): Arg[] => {
	const b = toBytes;
	switch (change.op) {
		case "set":
			return [
				"set",
				b(change.value),
				change.expect ? 1 : 0,
				change.expect ? b(change.expect) : "",
			];
		case "jsonset":
			return ["jsonset", change.value, change.expect];
		case "hset":
			return [
				"hset",
				b(change.field),
				b(change.value),
				change.expect ? 1 : 0,
				change.expect ? b(change.expect) : "",
			];
		case "hdel":
			return ["hdel", b(change.field), b(change.expect)];
		case "lset":
			return ["lset", change.index, b(change.value), b(change.expect)];
		case "ldel":
			return ["ldel", change.index, b(change.expect)];
		case "push":
			return [change.side === "left" ? "lpush" : "rpush", b(change.value)];
		case "sadd":
			return ["sadd", b(change.member)];
		case "srem":
			return ["srem", b(change.member)];
		case "zadd":
			return [
				"zadd",
				b(change.member),
				change.score,
				change.expect === null ? 0 : 1,
				change.expect ?? "",
			];
		case "zrem":
			return ["zrem", b(change.member)];
		case "xadd":
			return [
				"xadd",
				change.id,
				change.fields.length,
				...change.fields.flatMap(([f, v]) => [b(f), b(v)]),
			];
		case "xdel":
			return ["xdel", change.id];
	}
};

// Lua scripts aren't rolled back when they fail halfway, so every check runs
// before the first write. List removals go through a placeholder so earlier
// removals don't shift the indexes of later ones.
const APPLY_SCRIPT = `
local k = KEYS[1]
local want = ARGV[1]
local t = redis.call('TYPE', k).ok
if t == 'none' then return redis.error_reply('CONFLICT The key no longer exists.') end
if t ~= want then return redis.error_reply('CONFLICT The key is now a ' .. t .. '.') end

local ops, i = {}, 2
local sizes = { set = 3, jsonset = 2, hset = 4, hdel = 2, lset = 3, ldel = 2, lpush = 1, rpush = 1, sadd = 1, srem = 1, zadd = 4, zrem = 1, xdel = 1 }
while i <= #ARGV do
	local op = ARGV[i]
	local n = sizes[op]
	if op == 'xadd' then n = 2 + 2 * tonumber(ARGV[i + 2]) end
	if not n then return redis.error_reply('ERR unknown change ' .. op) end
	local a = {}
	for j = 1, n do a[j] = ARGV[i + j] end
	ops[#ops + 1] = { op = op, a = a, n = #ops + 1 }
	i = i + n + 1
end

local function conflict(what)
	return redis.error_reply('CONFLICT ' .. what .. ' changed since you loaded it. Reload to see the current value.')
end

for _, o in ipairs(ops) do
	local op, a = o.op, o.a
	if op == 'set' and a[2] == '1' and redis.call('GET', k) ~= a[3] then return conflict('The value') end
	if op == 'jsonset' and redis.call('JSON.GET', k, '$') ~= a[2] then return conflict('The document') end
	if op == 'hset' then
		local cur = redis.call('HGET', k, a[1])
		if a[3] == '1' and cur ~= a[4] then return conflict('Field "' .. a[1] .. '"') end
		if a[3] == '0' and cur then return redis.error_reply('CONFLICT Field "' .. a[1] .. '" already exists.') end
	end
	if op == 'hdel' and redis.call('HGET', k, a[1]) ~= a[2] then return conflict('Field "' .. a[1] .. '"') end
	if (op == 'lset' or op == 'ldel') and redis.call('LINDEX', k, a[1]) ~= a[op == 'lset' and 3 or 2] then
		return conflict('Item ' .. a[1])
	end
	if op == 'srem' and redis.call('SISMEMBER', k, a[1]) == 0 then return conflict('Member "' .. a[1] .. '"') end
	if op == 'zadd' then
		local cur = redis.call('ZSCORE', k, a[1])
		if a[3] == '1' and cur ~= a[4] then return conflict('Member "' .. a[1] .. '"') end
		if a[3] == '0' and cur then return redis.error_reply('CONFLICT Member "' .. a[1] .. '" already exists.') end
	end
	if op == 'zrem' and not redis.call('ZSCORE', k, a[1]) then return conflict('Member "' .. a[1] .. '"') end
	if op == 'xdel' and #redis.call('XRANGE', k, a[1], a[1]) == 0 then return conflict('Entry ' .. a[1]) end
end

local ttl = redis.call('PTTL', k)
local tomb = nil
local applied = 0
for _, o in ipairs(ops) do
	local op, a = o.op, o.a
	if op == 'set' then redis.call('SET', k, a[1])
	elseif op == 'jsonset' then redis.call('JSON.SET', k, '$', a[1])
	elseif op == 'hset' then redis.call('HSET', k, a[1], a[2])
	elseif op == 'hdel' then redis.call('HDEL', k, a[1])
	elseif op == 'lset' then redis.call('LSET', k, a[1], a[2])
	elseif op == 'ldel' then
		tomb = tomb or ('__openhost_removed_' .. redis.sha1hex(k .. ttl))
		redis.call('LSET', k, a[1], tomb)
	elseif op == 'sadd' then redis.call('SADD', k, a[1])
	elseif op == 'srem' then redis.call('SREM', k, a[1])
	elseif op == 'zadd' then redis.call('ZADD', k, a[2], a[1])
	elseif op == 'zrem' then redis.call('ZREM', k, a[1])
	elseif op == 'xdel' then redis.call('XDEL', k, a[1])
	elseif op == 'xadd' then
		local args = { 'XADD', k, a[1] }
		for j = 3, #a do args[#args + 1] = a[j] end
		redis.call(unpack(args))
	end
	if op ~= 'lpush' and op ~= 'rpush' then applied = applied + 1 end
end
if tomb then redis.call('LREM', k, 0, tomb) end
for _, o in ipairs(ops) do
	if o.op == 'lpush' then redis.call('LPUSH', k, o.a[1]); applied = applied + 1 end
	if o.op == 'rpush' then redis.call('RPUSH', k, o.a[1]); applied = applied + 1 end
end
if ttl > 0 and redis.call('PTTL', k) == -1 then redis.call('PEXPIRE', k, ttl) end
return applied
`;

export const applyRedisChanges = async (
	target: RedisTarget,
	key: RedisText,
	type: string,
	changes: RedisChange[],
) => {
	try {
		const applied = await evalScript(
			target,
			APPLY_SCRIPT,
			[toBytes(key)],
			[type, ...changes.flatMap(flat)],
		);
		return { applied: num(applied) };
	} catch (error) {
		if (error instanceof RedisEditorError) {
			const conflict = /CONFLICT (.*?)(?: script: [0-9a-f]+.*)?$/s.exec(
				error.message,
			);
			if (conflict) {
				throw new RedisEditorError(`Nothing was saved. ${conflict[1]?.trim()}`);
			}
		}
		throw error;
	}
};

export type RedisCommandResult = {
	/** The command as typed, or a whole MULTI … EXEC block. */
	command: string;
	line: number;
	output: string;
	error: boolean;
	truncated: boolean;
};

export type RedisRunResult = {
	results: RedisCommandResult[];
	durationMs: number;
	/** Set when redis-cli stopped before running every command. */
	stopped: string | null;
};

// These stream replies forever, or would point the shell somewhere else.
const BLOCKED = new Set([
	"subscribe",
	"psubscribe",
	"ssubscribe",
	"monitor",
	"sync",
	"psync",
	"connect",
	"quit",
	"exit",
	"reset",
]);

const OUTPUT_CAP = 1024 * 1024;

/**
 * Splits console input into commands, one per line, and rejects the ones
 * the editor can't run. Lines starting with `#` or `//` are comments.
 */
export const parseRedisCommands = (script: string) => {
	const commands: { line: number; args: Uint8Array[]; text: string }[] = [];
	const lines = script.split(/\r?\n/);
	for (const [index, line] of lines.entries()) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("//")) {
			continue;
		}
		let args: Uint8Array[];
		try {
			args = splitArgs(trimmed);
		} catch (error) {
			throw new RedisEditorError(
				`Line ${index + 1}: ${error instanceof RedisArgsError ? error.message : "can't be read"}.`,
			);
		}
		if (args.length === 0) continue;
		const name = bytesToString(args[0] as Uint8Array).toLowerCase();
		if (BLOCKED.has(name)) {
			throw new RedisEditorError(
				`Line ${index + 1}: ${name.toUpperCase()} can't run in the editor.`,
			);
		}
		commands.push({ line: index + 1, args, text: trimmed });
	}
	return commands;
};

/**
 * Runs commands like redis-cli does and keeps each command's printed reply.
 * An ECHO with a random mark goes before every command to tell the replies
 * apart; inside MULTI the marks would be queued too, so a transaction is
 * kept together as one entry.
 */
export const runRedisCommands = async (
	target: RedisTarget,
	script: string,
	{ timeoutMs = 30_000 }: { timeoutMs?: number } = {},
): Promise<RedisRunResult> => {
	const commands = parseRedisCommands(script);
	if (commands.length === 0) {
		throw new RedisEditorError("There's nothing to run.");
	}

	const groups: { line: number; text: string[]; args: Uint8Array[][] }[] = [];
	let inMulti = false;
	for (const command of commands) {
		const name = bytesToString(command.args[0] as Uint8Array).toLowerCase();
		if (inMulti) {
			const group = groups[groups.length - 1];
			group?.text.push(command.text);
			group?.args.push(command.args);
			if (name === "exec" || name === "discard") inMulti = false;
			continue;
		}
		groups.push({
			line: command.line,
			text: [command.text],
			args: [command.args],
		});
		if (name === "multi") inMulti = true;
	}

	const mark = `\u0001OH${Math.random().toString(36).slice(2, 10)}`;
	const markLine = (i: number) =>
		`"${escapeBytes(encoder.encode(`${mark}${i}`))}"`;
	const lines = [...preamble(target)];
	groups.forEach((group, i) => {
		lines.push(`ECHO ${quote(`${mark}${i}`)}`);
		for (const args of group.args) lines.push(args.map(quote).join(" "));
	});
	lines.push(`ECHO ${quote(`${mark}end`)}`);

	const found = await container(target);
	const started = Date.now();
	const result = await execInContainer({
		serverId: target.serverId,
		containerId: found.Id,
		args: cliArgs(["--no-raw", "--no-auth-warning"]),
		input: `${lines.join("\n")}\n`,
		timeoutMs,
	});
	const durationMs = Date.now() - started;
	if (result.exitCode === 127 || /no redis-cli/.test(result.stderr)) {
		throw new RedisEditorError(
			"This image has no redis-cli, which the editor needs.",
		);
	}

	const out = result.stdout.split("\n");
	const firstMark = out.indexOf(markLine(0));
	const head = out.slice(0, firstMark === -1 ? out.length : firstMark);
	const signInError = head.find((l) => l.startsWith("(error)"));
	if (signInError) {
		throw new RedisEditorError(
			/out of range/i.test(signInError)
				? `Database ${target.db} doesn't exist on this server.`
				: `Couldn't sign in: ${signInError.replace("(error) ", "")}`,
		);
	}

	const results: RedisCommandResult[] = [];
	let stopped: string | null = null;
	for (const [i, group] of groups.entries()) {
		const start = out.indexOf(markLine(i));
		if (start === -1) {
			stopped =
				result.stderr
					.split("\n")
					.filter((l) => l.trim())
					.join("\n") ||
				(result.exitCode !== 0
					? "The commands were stopped after the time limit."
					: "redis-cli stopped early.");
			break;
		}
		let end = out.indexOf(markLine(i + 1), start + 1);
		if (end === -1)
			end = out.indexOf(
				`"${escapeBytes(encoder.encode(`${mark}end`))}"`,
				start + 1,
			);
		if (end === -1) end = out.length;
		let output = out
			.slice(start + 1, end)
			.join("\n")
			.replace(/\n+$/, "");
		const truncated = output.length > OUTPUT_CAP;
		if (truncated) output = output.slice(0, OUTPUT_CAP);
		results.push({
			command: group.text.join("\n"),
			line: group.line,
			output,
			error:
				output.startsWith("(error)") ||
				/\n\d+\) \(error\)/.test(output) ||
				output.startsWith("ERR"),
			truncated,
		});
	}
	if (result.truncated) stopped = "The output was too large to show.";

	return { results, durationMs, stopped };
};
