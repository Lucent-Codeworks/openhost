import { parseRedisCommands } from "@dokploy/server/utils/database-editor/redis";
import {
	bytesToString,
	escapeBytes,
	formatCommand,
	fromBytes,
	parseQuotedJson,
	splitArgs,
	toBytes,
	unescapeBytes,
} from "@dokploy/server/utils/database-editor/redis-args";
import { describe, expect, it } from "vitest";

const strings = (value: unknown): unknown =>
	value instanceof Uint8Array
		? bytesToString(value)
		: Array.isArray(value)
			? value.map(strings)
			: value;

describe("redis-cli quoting", () => {
	it("round-trips every byte", () => {
		const bytes = new Uint8Array(256).map((_, i) => i);
		expect(unescapeBytes(escapeBytes(bytes))).toEqual(bytes);
	});

	it("keeps UTF-8 text and escapes binary", () => {
		expect(fromBytes(new TextEncoder().encode("héllo\n"))).toEqual({
			v: "héllo\n",
		});
		expect(fromBytes(new Uint8Array([0x61, 0xff]))).toEqual({
			v: "a\\xff",
			b: true,
		});
		expect(toBytes({ v: "a\\xff", b: true })).toEqual(
			new Uint8Array([0x61, 0xff]),
		);
	});

	it("splits lines like redis-cli", () => {
		const args = splitArgs(`SET "a b" 'it\\'s' "\\x00\\n" plain`).map(
			bytesToString,
		);
		expect(args).toEqual(["SET", "a b", "it's", "\u0000\n", "plain"]);
		expect(() => splitArgs(`GET "open`)).toThrow();
		expect(() => splitArgs(`GET "a"b`)).toThrow();
	});

	it("formats commands that split back to the same arguments", () => {
		const line = formatCommand([
			"HSET",
			{ v: "user:1" },
			{ v: 'say "hi" \\ there' },
			{ v: "\\xff", b: true },
		]);
		expect(splitArgs(line).map(escapeBytes)).toEqual([
			"HSET",
			"user:1",
			'say \\"hi\\" \\\\ there',
			"\\xff",
		]);
	});

	it("reads --quoted-json replies, quotes included", () => {
		expect(strings(parseQuotedJson(`"OK"`))).toBe("OK");
		expect(strings(parseQuotedJson(`"[{\\\\"a\\\\":[1,2]}]"`))).toBe(
			'[{"a":[1,2]}]',
		);
		expect(
			strings(parseQuotedJson(`["back\\\\\\\\slash", 5, null, ["x"]]`)),
		).toEqual(["back\\slash", 5, null, ["x"]]);
		expect(parseQuotedJson(`"\\\\xff"`)).toEqual(new Uint8Array([0xff]));
		expect(() => parseQuotedJson("# Keyspace")).toThrow();
	});
});

describe("parseRedisCommands", () => {
	it("skips comments and keeps line numbers", () => {
		const commands = parseRedisCommands("# hi\n\nGET a\n// x\nSET b 1");
		expect(commands.map((c) => [c.line, c.text])).toEqual([
			[3, "GET a"],
			[5, "SET b 1"],
		]);
	});

	it("rejects commands that never finish", () => {
		expect(() => parseRedisCommands("GET a\nsubscribe news")).toThrow(
			/Line 2: SUBSCRIBE/,
		);
	});
});
