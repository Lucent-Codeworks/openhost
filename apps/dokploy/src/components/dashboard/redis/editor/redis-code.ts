import {
	formatArg,
	formatCommand,
	type RedisText,
} from "@dokploy/server/utils/database-editor/redis-args";
import type { RouterOutputs } from "~/utils/api";

export type { RedisText };
export { formatArg, formatCommand };

export type RedisOverview = RouterOutputs["redisEditor"]["overview"];
export type RedisKeySummary =
	RouterOutputs["redisEditor"]["keys"]["keys"][number];
export type RedisKeyDetail = RouterOutputs["redisEditor"]["key"];
export type RedisKeyValue = RedisKeyDetail["value"];
export type RedisRunResult = RouterOutputs["redisEditor"]["run"];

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

export const TYPE_LABEL: Record<string, string> = {
	string: "String",
	hash: "Hash",
	list: "List",
	set: "Set",
	zset: "Sorted set",
	stream: "Stream",
	"ReJSON-RL": "JSON",
	"TSDB-TYPE": "Time series",
	"MBbloom--": "Bloom filter",
	MBbloomCF: "Cuckoo filter",
	vectorset: "Vector set",
};

export const typeLabel = (type: string) => TYPE_LABEL[type] ?? type;

export const KEY_TYPES = [
	"string",
	"hash",
	"list",
	"set",
	"zset",
	"stream",
	"ReJSON-RL",
] as const;

export type CreatableType = (typeof KEY_TYPES)[number];

export const sameText = (a: RedisText, b: RedisText) =>
	a.v === b.v && !!a.b === !!b.b;

export const keyId = (key: RedisText) => `${key.b ? "b" : "t"}:${key.v}`;

/** The key as a human reads it; binary keys keep their escapes. */
export const keyLabel = (key: RedisText) => key.v;

export const formatTtl = (ms: number) => {
	if (ms < 0) return "No expiry";
	const s = Math.ceil(ms / 1000);
	if (s < 60) return `${s}s`;
	if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
	if (s < 86_400)
		return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
	return `${Math.floor(s / 86_400)}d ${Math.floor((s % 86_400) / 3600)}h`;
};

export const formatBytes = (n: number) => {
	if (n < 1024) return `${n} B`;
	const units = ["KB", "MB", "GB", "TB"];
	let v = n / 1024;
	let i = 0;
	while (v >= 1024 && i < units.length - 1) {
		v /= 1024;
		i++;
	}
	return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
};

export const lengthLabel = (type: string, length: number) => {
	if (length < 0) return "";
	if (type === "string") return formatBytes(length);
	const unit =
		type === "hash"
			? "field"
			: type === "zset" || type === "set"
				? "member"
				: type === "stream"
					? "entry"
					: "item";
	const plural = unit === "entry" ? "entries" : `${unit}s`;
	return `${length.toLocaleString()} ${length === 1 ? unit : plural}`;
};

/** Escapes glob characters so a key name matches only itself in SCAN. */
export const globEscape = (text: string) => text.replace(/[*?[\]\\]/g, "\\$&");

const SCORE = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$|^[-+]?inf$/i;

export const scoreProblem = (score: string) =>
	SCORE.test(score.trim()) ? null : "a number";

/** The commands a grid save stands for, for the preview. */
export const changesToCommands = (key: RedisText, changes: RedisChange[]) => {
	const k = formatArg(key);
	const lines: string[] = [];
	let removedPlaceholder = false;
	for (const c of changes) {
		switch (c.op) {
			case "set":
				lines.push(`SET ${k} ${formatArg(c.value)} KEEPTTL`);
				break;
			case "jsonset":
				lines.push(`JSON.SET ${k} $ ${formatArg(c.value)}`);
				break;
			case "hset":
				lines.push(`HSET ${k} ${formatArg(c.field)} ${formatArg(c.value)}`);
				break;
			case "hdel":
				lines.push(`HDEL ${k} ${formatArg(c.field)}`);
				break;
			case "lset":
				lines.push(`LSET ${k} ${c.index} ${formatArg(c.value)}`);
				break;
			case "ldel":
				lines.push(`LSET ${k} ${c.index} __removed__`);
				removedPlaceholder = true;
				break;
			case "push":
				break;
			case "sadd":
				lines.push(`SADD ${k} ${formatArg(c.member)}`);
				break;
			case "srem":
				lines.push(`SREM ${k} ${formatArg(c.member)}`);
				break;
			case "zadd":
				lines.push(`ZADD ${k} ${c.score.trim()} ${formatArg(c.member)}`);
				break;
			case "zrem":
				lines.push(`ZREM ${k} ${formatArg(c.member)}`);
				break;
			case "xadd":
				lines.push(
					`XADD ${k} ${c.id} ${c.fields.map(([f, v]) => `${formatArg(f)} ${formatArg(v)}`).join(" ")}`,
				);
				break;
			case "xdel":
				lines.push(`XDEL ${k} ${c.id}`);
				break;
		}
	}
	if (removedPlaceholder) lines.push(`LREM ${k} 0 __removed__`);
	for (const c of changes) {
		if (c.op === "push") {
			lines.push(
				`${c.side === "left" ? "LPUSH" : "RPUSH"} ${k} ${formatArg(c.value)}`,
			);
		}
	}
	return lines.join("\n");
};

export type NewKey = {
	name: string;
	type: CreatableType;
	ttlSeconds: string;
	/** string: the value; json: the document. */
	value: string;
	/** hash: field/value; zset: member/score; stream: field/value. */
	pairs: [string, string][];
	/** list and set items. */
	items: string[];
};

/** Commands that create a key, failing rather than touching one that exists. */
export const newKeyCommands = (key: NewKey) => {
	const k = formatArg(key.name);
	const ttl = Number(key.ttlSeconds);
	const expire = key.ttlSeconds.trim() && ttl > 0 ? Math.round(ttl) : null;
	const lines: string[] = [];
	const pairs = key.pairs.filter(([a]) => a !== "");
	const items = key.items.filter((v) => v !== "");
	switch (key.type) {
		case "string":
			lines.push(
				`SET ${k} ${formatArg(key.value)} NX${expire ? ` EX ${expire}` : ""}`,
			);
			return lines.join("\n");
		case "ReJSON-RL":
			lines.push(`JSON.SET ${k} $ ${formatArg(key.value.trim() || "{}")} NX`);
			break;
		case "hash":
			lines.push(
				`HSET ${k} ${pairs.map(([f, v]) => `${formatArg(f)} ${formatArg(v)}`).join(" ")}`,
			);
			break;
		case "list":
			lines.push(`RPUSH ${k} ${items.map(formatArg).join(" ")}`);
			break;
		case "set":
			lines.push(`SADD ${k} ${items.map(formatArg).join(" ")}`);
			break;
		case "zset":
			lines.push(
				`ZADD ${k} ${pairs.map(([m, s]) => `${s.trim() || "0"} ${formatArg(m)}`).join(" ")}`,
			);
			break;
		case "stream":
			lines.push(
				`XADD ${k} * ${pairs.map(([f, v]) => `${formatArg(f)} ${formatArg(v)}`).join(" ")}`,
			);
			break;
	}
	if (expire) lines.push(`EXPIRE ${k} ${expire}`);
	return lines.join("\n");
};

export const newKeyProblem = (key: NewKey): string | null => {
	if (!key.name) return "Enter a key name.";
	const pairs = key.pairs.filter(([a]) => a !== "");
	const items = key.items.filter((v) => v !== "");
	if (key.ttlSeconds.trim() && !(Number(key.ttlSeconds) > 0)) {
		return "The expiry must be a positive number of seconds.";
	}
	switch (key.type) {
		case "ReJSON-RL":
			try {
				JSON.parse(key.value.trim() || "{}");
			} catch {
				return "The JSON document isn't valid.";
			}
			return null;
		case "hash":
		case "stream":
			return pairs.length === 0
				? `Add at least one ${key.type === "hash" ? "field" : "field to the first entry"}.`
				: null;
		case "zset": {
			if (pairs.length === 0) return "Add at least one member.";
			const bad = pairs.find(([, s]) => s.trim() && scoreProblem(s));
			return bad ? `The score of "${bad[0]}" isn't a number.` : null;
		}
		case "list":
		case "set":
			return items.length === 0 ? "Add at least one item." : null;
	}
	return null;
};
