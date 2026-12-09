import { parseCsv } from "@dokploy/server/utils/database-editor/csv";
import {
	leadingKeyword,
	splitPostgresSql,
} from "@dokploy/server/utils/database-editor/sql-split";
import { describe, expect, it } from "vitest";

const sqls = (text: string) => splitPostgresSql(text).map((s) => s.sql);

describe("splitPostgresSql", () => {
	it("splits at top-level semicolons", () => {
		expect(sqls("select 1; select 2;\n\nselect 3")).toEqual([
			"select 1",
			"select 2",
			"select 3",
		]);
	});

	it("ignores semicolons in strings, identifiers and comments", () => {
		expect(
			sqls(
				`select 'a;b', "c;d", E'e\\';f' -- g;h\n; /* i; /* nested; */ j; */ select 2`,
			),
		).toEqual([
			`select 'a;b', "c;d", E'e\\';f' -- g;h`,
			"/* i; /* nested; */ j; */ select 2",
		]);
	});

	it("keeps dollar-quoted bodies whole", () => {
		expect(
			sqls(
				"create function f() returns int as $fn$ begin return 1; end; $fn$ language plpgsql; do $$ begin null; end $$;",
			),
		).toHaveLength(2);
	});

	it("drops comment-only statements", () => {
		expect(sqls("-- nothing here;\n/* still nothing */;")).toEqual([]);
	});

	it("reports the line each statement starts on", () => {
		expect(
			splitPostgresSql("select 1;\n\n  select\n2;").map((s) => s.line),
		).toEqual([1, 3]);
	});

	it("rejects psql meta-commands", () => {
		expect(() => splitPostgresSql("select 1 \\gexec")).toThrow(/meta-commands/);
		expect(() => splitPostgresSql("\\! ls")).toThrow(/meta-commands/);
	});

	it("allows backslashes inside literals", () => {
		expect(sqls("select 'C:\\temp'; select E'\\n'")).toHaveLength(2);
	});
});

describe("leadingKeyword", () => {
	it("skips comments and parentheses", () => {
		expect(leadingKeyword("-- hi\n (select 1)")).toBe("SELECT");
		expect(leadingKeyword("/* x */ insert into t values (1)")).toBe("INSERT");
	});
});

describe("parseCsv", () => {
	it("handles quotes, escaped quotes and embedded newlines", () => {
		expect(parseCsv('id,name\n1,"a,""b\nc"\n2,\n')).toEqual([
			["id", "name"],
			["1", 'a,"b\nc'],
			["2", ""],
		]);
	});
});
