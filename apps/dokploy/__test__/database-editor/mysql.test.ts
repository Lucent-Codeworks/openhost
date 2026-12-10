import { splitMysqlSql } from "@dokploy/server/utils/database-editor/mysql-split";
import { parseMysqlXml } from "@dokploy/server/utils/database-editor/mysql-xml";
import { describe, expect, it } from "vitest";
import { mysqlDialect } from "@/components/dashboard/database/editor/dialect-mysql";
import {
	buildQuerySql,
	emptyQuery,
} from "@/components/dashboard/database/editor/query-model";

describe("splitMysqlSql", () => {
	it("splits on semicolons outside quotes and comments", () => {
		const parts = splitMysqlSql(
			'SELECT \'a;b\', `c;d`;\n# note; here\nSELECT "e\\";f"; -- x;y\nSELECT 1 /* ; */;',
		);
		expect(parts.map((p) => p.sql.trim())).toEqual([
			"SELECT 'a;b', `c;d`",
			'# note; here\nSELECT "e\\";f"',
			"-- x;y\nSELECT 1 /* ; */",
		]);
	});

	it("follows DELIMITER changes for procedure bodies", () => {
		const parts = splitMysqlSql(
			"DELIMITER //\nCREATE PROCEDURE p() BEGIN SELECT 1; SELECT 2; END//\nDELIMITER ;\nCALL p();",
		);
		expect(parts).toHaveLength(2);
		expect(parts[0]?.sql).toContain("SELECT 1; SELECT 2; END");
		expect(parts[1]?.sql.trim()).toBe("CALL p()");
		expect(parts[1]?.line).toBe(4);
	});
});

describe("parseMysqlXml", () => {
	it("reads result sets, nulls and entities", () => {
		const sets = parseMysqlXml(`<?xml version="1.0"?>
<resultset statement="SELECT 1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <row>
	<field name="a">1 &amp; 2 &lt;3&gt;</field>
	<field name="b" xsi:nil="true" />
  </row>
</resultset>
<resultset statement="SELECT 2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
</resultset>`);
		expect(sets).toHaveLength(2);
		expect(sets[0]?.columns).toEqual(["a", "b"]);
		expect(sets[0]?.rows).toEqual([["1 & 2 <3>", null]]);
		expect(sets[1]?.rows).toEqual([]);
	});
});

describe("mysql dialect", () => {
	it("saves through a procedure that checks each matched row", () => {
		const { sql, continueOnError } = mysqlDialect.changes(
			{ schema: "app", name: "t" },
			[
				{ kind: "update", key: { id: "1" }, values: { name: "it's" } },
				{ kind: "delete", key: { id: "2" } },
				{ kind: "insert", values: {} },
			],
		);
		expect(continueOnError).toBe(true);
		expect(sql).toMatch(/^DELIMITER /);
		expect(sql).toContain(
			"UPDATE `app`.`t` SET `name` = 'it''s' WHERE `id` = '1';",
		);
		expect(sql).toContain("INSERT INTO `app`.`t` () VALUES ();");
		expect(sql.match(/SIGNAL SQLSTATE/g)).toHaveLength(2);
		expect(sql).toMatch(/DROP PROCEDURE `app`\.`oh_save_\w+`;$/);
	});

	it("returns nothing when there are no changes", () => {
		expect(mysqlDialect.changes({ schema: "app", name: "t" }, []).sql).toBe("");
	});

	it("builds queries with backticks and case-insensitive LIKE", () => {
		const sql = buildQuerySql(
			{
				...emptyQuery(),
				base: { schema: "app", name: "order", alias: "order" },
				filters: [
					{
						ref: { source: "order", column: "note" },
						operator: "contains",
						value: "50%",
					},
				],
			},
			mysqlDialect,
		);
		expect(sql).toContain("FROM app.`order`");
		expect(sql).toContain("WHERE CAST(`order`.note AS CHAR) LIKE '%50\\\\%%'");
	});
});
