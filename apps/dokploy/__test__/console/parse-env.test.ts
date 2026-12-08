import { describe, expect, it } from "vitest";
import { parseEnv } from "@/components/console/application/parse-env";

describe("parseEnv", () => {
	it("reads plain assignments and skips comments and blank lines", () => {
		expect(parseEnv("# config\nA=1\n\nB = two\n")).toEqual([
			{ key: "A", value: "1", line: 2 },
			{ key: "B", value: "two", line: 4 },
		]);
	});

	it("strips export, quotes and trailing comments", () => {
		expect(
			parseEnv("export A=1\nB=\"x # y\"\nC='z'\nD=raw # note").map((e) => [
				e.key,
				e.value,
			]),
		).toEqual([
			["A", "1"],
			["B", "x # y"],
			["C", "z"],
			["D", "raw"],
		]);
	});

	it("keeps values that contain = and shared references", () => {
		expect(
			parseEnv("URL=postgres://u:p@h/db?a=b\nREF=${{project.DB}}"),
		).toEqual([
			{ key: "URL", value: "postgres://u:p@h/db?a=b", line: 1 },
			{ key: "REF", value: "${{project.DB}}", line: 2 },
		]);
	});

	it("joins double-quoted values that span lines", () => {
		expect(parseEnv('KEY="-----BEGIN\nabc\n-----END"\nNEXT=1')).toEqual([
			{ key: "KEY", value: "-----BEGIN\nabc\n-----END", line: 1 },
			{ key: "NEXT", value: "1", line: 4 },
		]);
	});

	it("lists lines that aren't assignments instead of hiding them", () => {
		expect(parseEnv("JUST_A_KEY")).toEqual([
			{ key: "JUST_A_KEY", value: "", line: 1 },
		]);
	});
});
