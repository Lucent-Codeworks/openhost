/**
 * Byte-exact conversions between Redis values and the quoted text redis-cli
 * reads and prints. Shared by the server runner and the editor UI, so it
 * stays free of Node APIs.
 */

/**
 * A Redis string as the editor shows it. Values that aren't valid UTF-8 come
 * as `b: true`, with `v` in redis-cli's escaped form (`\xff`), so they can be
 * edited and written back byte for byte.
 */
export type RedisText = { v: string; b?: true };

export class RedisArgsError extends Error {}

const encoder = new TextEncoder();
const strictDecoder = new TextDecoder("utf-8", { fatal: true });

const ESCAPES: Record<number, string> = {
	92: "\\\\",
	34: '\\"',
	10: "\\n",
	13: "\\r",
	9: "\\t",
	7: "\\a",
	8: "\\b",
};

/** redis-cli's `sdscatrepr` without the surrounding quotes. */
export const escapeBytes = (bytes: Uint8Array) => {
	let out = "";
	for (const byte of bytes) {
		const escaped = ESCAPES[byte];
		if (escaped) out += escaped;
		else if (byte >= 0x20 && byte <= 0x7e) out += String.fromCharCode(byte);
		else out += `\\x${byte.toString(16).padStart(2, "0")}`;
	}
	return out;
};

const isHex = (c: string | undefined) => !!c && /^[0-9a-fA-F]$/.test(c);

/** Reverses `escapeBytes`; also reads redis-cli's quoted output. */
export const unescapeBytes = (text: string) => {
	const out: number[] = [];
	const push = (s: string) => out.push(...encoder.encode(s));
	for (let i = 0; i < text.length; i++) {
		const c = text[i] as string;
		if (c !== "\\" || i === text.length - 1) {
			const code = text.codePointAt(i) ?? 0;
			if (code > 0xffff) i++;
			push(String.fromCodePoint(code));
			continue;
		}
		const next = text[++i] as string;
		if (next === "x" && isHex(text[i + 1]) && isHex(text[i + 2])) {
			out.push(Number.parseInt(text.slice(i + 1, i + 3), 16));
			i += 2;
			continue;
		}
		const simple: Record<string, number> = {
			n: 0x0a,
			r: 0x0d,
			t: 0x09,
			a: 0x07,
			b: 0x08,
		};
		const byte = simple[next];
		if (byte !== undefined) out.push(byte);
		else push(next);
	}
	return new Uint8Array(out);
};

export const quoteBytes = (bytes: Uint8Array) => `"${escapeBytes(bytes)}"`;

export const toBytes = (value: RedisText | string) =>
	typeof value === "string"
		? encoder.encode(value)
		: value.b
			? unescapeBytes(value.v)
			: encoder.encode(value.v);

export const fromBytes = (bytes: Uint8Array): RedisText => {
	try {
		return { v: strictDecoder.decode(bytes) };
	} catch {
		return { v: escapeBytes(bytes), b: true };
	}
};

/** Whether redis-cli would read `text` back as the same single argument. */
const isBare = (text: string) =>
	text.length > 0 && /^[\w.:\-+*/@#$%^&=?!,<>~[\]{}|]+$/.test(text);

/** One argument as it would be typed into redis-cli. */
export const formatArg = (value: RedisText | string) => {
	if (typeof value === "string") {
		return isBare(value) ? value : quoteBytes(encoder.encode(value));
	}
	if (!value.b && isBare(value.v)) return value.v;
	return quoteBytes(toBytes(value));
};

export const formatCommand = (args: (RedisText | string)[]) =>
	args.map(formatArg).join(" ");

const isSpace = (c: string | undefined) =>
	c === " " ||
	c === "\n" ||
	c === "\r" ||
	c === "\t" ||
	c === "\v" ||
	c === "\f";

/**
 * Splits one line the way redis-cli does (`sdssplitargs`): double quotes take
 * C escapes and `\xHH`, single quotes only `\'`.
 */
export const splitArgs = (line: string): Uint8Array[] => {
	const args: Uint8Array[] = [];
	let i = 0;
	while (true) {
		while (isSpace(line[i])) i++;
		if (i >= line.length) return args;

		const quote = line[i] === '"' || line[i] === "'" ? line[i] : null;
		if (!quote) {
			const start = i;
			while (i < line.length && !isSpace(line[i])) i++;
			args.push(encoder.encode(line.slice(start, i)));
			continue;
		}

		let raw = "";
		i++;
		let closed = false;
		while (i < line.length) {
			const c = line[i] as string;
			if (c === "\\" && i + 1 < line.length) {
				if (quote === "'") {
					if (line[i + 1] === "'") {
						raw += "\\'";
						i += 2;
						continue;
					}
					raw += "\\\\";
					i++;
					continue;
				}
				raw += c + line[i + 1];
				i += 2;
				continue;
			}
			if (c === quote) {
				closed = true;
				i++;
				break;
			}
			raw += c === "\\" ? "\\\\" : c;
			i++;
		}
		if (!closed) throw new RedisArgsError("Unbalanced quotes");
		if (i < line.length && !isSpace(line[i])) {
			throw new RedisArgsError("A closing quote must be followed by a space");
		}
		args.push(unescapeBytes(raw));
	}
};

export const bytesToString = (bytes: Uint8Array) =>
	new TextDecoder().decode(bytes);

/**
 * Reads one line of `redis-cli --quoted-json` output. Despite the name it
 * isn't JSON: strings hold redis-cli's escaped form with every backslash
 * doubled, and quotes inside them aren't escaped again (`"say \\"hi\\""`).
 * Strings come back as bytes.
 */
export const parseQuotedJson = (line: string): unknown => {
	let i = 0;
	const fail = (): never => {
		throw new RedisArgsError(`Unexpected reply at ${i}`);
	};
	const space = () => {
		while (line[i] === " ") i++;
	};
	const string = () => {
		i++;
		let repr = "";
		let pending = false;
		while (i < line.length) {
			const c = line[i] as string;
			if (c === "\\") {
				const next = line[i + 1];
				const simple: Record<string, string> = {
					n: "\n",
					r: "\r",
					t: "\t",
					"/": "/",
					'"': '"',
				};
				if (next === "\\") repr += "\\";
				else if (next === "u") {
					repr += String.fromCharCode(
						Number.parseInt(line.slice(i + 2, i + 6), 16),
					);
					i += 4;
				} else if (next !== undefined && simple[next]) repr += simple[next];
				else fail();
				i += 2;
				pending = next === "\\" ? !pending : false;
				continue;
			}
			i++;
			if (c === '"' && !pending) return unescapeBytes(repr);
			repr += c;
			pending = false;
		}
		return fail();
	};
	const value = (): unknown => {
		space();
		const c = line[i];
		if (c === '"') return string();
		if (c === "[" || c === "{") {
			const close = c === "[" ? "]" : "}";
			const list: unknown[] = [];
			const map: Record<string, unknown> = {};
			i++;
			space();
			if (line[i] === close) {
				i++;
				return c === "[" ? list : map;
			}
			while (true) {
				if (c === "[") list.push(value());
				else {
					space();
					const key = line[i] === '"' ? bytesToString(string()) : fail();
					space();
					if (line[i++] !== ":") fail();
					map[key] = value();
				}
				space();
				const sep = line[i++];
				if (sep === close) return c === "[" ? list : map;
				if (sep !== ",") fail();
			}
		}
		const word =
			/^(null|true|false|-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?|-?inf|nan)/.exec(
				line.slice(i),
			);
		if (!word) return fail();
		i += word[0].length;
		const w = word[0];
		if (w === "null") return null;
		if (w === "true" || w === "false") return w === "true";
		return Number(w.replace("inf", "Infinity").replace("nan", "NaN"));
	};
	const result = value();
	space();
	if (i < line.length) fail();
	return result;
};
