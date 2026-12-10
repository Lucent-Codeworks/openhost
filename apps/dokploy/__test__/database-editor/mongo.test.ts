import { prepareMongoScript } from "@dokploy/server/utils/database-editor/mongo";
import { shellLiteralToEjson } from "@dokploy/server/utils/database-editor/mongo-literal";
import { describe, expect, it } from "vitest";
import {
	cellLiteral,
	cellToEjson,
	changesToShell,
	collectionExpr,
	valueProblem,
} from "@/components/dashboard/mongo/editor/mongo-code";

describe("shellLiteralToEjson", () => {
	it("converts shell syntax to Extended JSON", () => {
		const out = JSON.parse(
			shellLiteralToEjson(
				`{ _id: ObjectId("0123456789ABCDEF01234567"), "n": { $gt: -1.5 }, at: ISODate("2024-01-02T00:00:00Z"), l: NumberLong("9007199254740993"), d: NumberDecimal("1.10"), name: /an+/i, tags: ['a', null, true] }`,
			),
		);
		expect(out).toEqual({
			_id: { $oid: "0123456789abcdef01234567" },
			n: { $gt: -1.5 },
			at: { $date: { $numberLong: "1704153600000" } },
			l: { $numberLong: "9007199254740993" },
			d: { $numberDecimal: "1.10" },
			name: { $regularExpression: { pattern: "an+", options: "i" } },
			tags: ["a", null, true],
		});
	});

	it("treats empty text as match-everything", () => {
		expect(shellLiteralToEjson("  ")).toBe("{}");
	});

	it("refuses anything that would run code", () => {
		expect(() => shellLiteralToEjson("{ a: foo() }")).toThrow(/foo/);
		expect(() => shellLiteralToEjson("{ a: x }")).toThrow(/Unsupported/);
		expect(() => shellLiteralToEjson("{ [k]: 1 }")).toThrow(/plain keys/);
		expect(() => shellLiteralToEjson("{ ...a }")).toThrow(/plain keys/);
		expect(() => shellLiteralToEjson('{ a: ObjectId("nope") }')).toThrow(
			/24 hex/,
		);
	});
});

describe("prepareMongoScript", () => {
	it("keeps the last expression's value", () => {
		expect(prepareMongoScript("const a = 1;\ndb.t.find({ a })")).toBe(
			"const a = 1;\nglobalThis.__ohResult = (db.t.find({ a }));\n;void 0;",
		);
	});

	it("turns use and show lines into calls", () => {
		expect(prepareMongoScript("use shop\nshow collections")).toBe(
			'use("shop");\nglobalThis.__ohResult = (show("collections"));\n;void 0;',
		);
	});

	it("leaves scripts that end in a statement alone", () => {
		expect(prepareMongoScript("for (const x of [1]) print(x)")).toBe(
			"for (const x of [1]) print(x)\n;void 0;",
		);
	});

	it("reports syntax errors with a position", () => {
		expect(() => prepareMongoScript("db.t.find(")).toThrow(/\(1:10\)/);
	});
});

describe("mongo shell code", () => {
	const ref = { database: "shop", name: "items" };

	it("writes cells with their exact BSON types", () => {
		expect(cellLiteral({ t: "long", v: "9007199254740993" })).toBe(
			'NumberLong("9007199254740993")',
		);
		expect(cellLiteral({ t: "double", v: "2" })).toBe("Double(2)");
		expect(cellLiteral({ t: "double", v: "2.5" })).toBe("2.5");
		expect(cellLiteral({ t: "string", v: 'say "hi"' })).toBe('"say \\"hi\\""');
		expect(
			cellLiteral({
				t: "object",
				v: "",
				c: '{"n":{"$numberInt":"1"},"at":{"$date":{"$numberLong":"0"}},"my key":true}',
			}),
		).toBe('{ n: 1, at: ISODate("1970-01-01T00:00:00.000Z"), "my key": true }');
	});

	it("finds documents by a canonical _id", () => {
		expect(cellToEjson({ t: "objectId", v: "0123456789abcdef01234567" })).toBe(
			'{"$oid":"0123456789abcdef01234567"}',
		);
		expect(cellToEjson({ t: "int", v: "7" })).toBe('{"$numberInt":"7"}');
	});

	it("previews a save as shell code", () => {
		expect(
			changesToShell(
				ref,
				[
					{
						kind: "update",
						id: '{"$oid":"0123456789abcdef01234567"}',
						label: "x",
						set: { qty: { t: "int", v: "4" } },
						unset: ["old"],
						expect: { qty: { t: "int", v: "3" }, old: null },
					},
					{ kind: "delete", id: '"a"', label: "a" },
				],
				"shop",
			),
		).toBe(
			[
				'db.getCollection("items").updateOne({ _id: ObjectId("0123456789abcdef01234567"), qty: 3, old: { $exists: false } }, { $set: { qty: 4 }, $unset: { old: "" } });',
				'db.getCollection("items").deleteOne({ _id: "a" });',
			].join("\n"),
		);
		expect(collectionExpr(ref, "other")).toBe(
			'db.getSiblingDB("shop").getCollection("items")',
		);
	});

	it("checks typed values before saving", () => {
		expect(valueProblem("int", "12")).toBeNull();
		expect(valueProblem("int", "3000000000")).toMatch(/32-bit/);
		expect(valueProblem("objectId", "xyz")).toMatch(/hex/);
		expect(valueProblem("bool", "yes")).toMatch(/true or false/);
		expect(valueProblem("string", "anything")).toBeNull();
	});
});
