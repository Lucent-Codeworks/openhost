import { describe, expect, it } from "vitest";
import { postgresDialect } from "@/components/dashboard/database/editor/dialect-postgres";
import {
	buildQuerySql,
	emptyQuery,
	uniqueAlias,
} from "@/components/dashboard/database/editor/query-model";

describe("buildQuerySql", () => {
	it("is empty until a table is chosen", () => {
		expect(buildQuerySql(emptyQuery(), postgresDialect)).toBe("");
	});

	it("builds joins, filters, grouping, sorting and limits", () => {
		const sql = buildQuerySql(
			{
				...emptyQuery(),
				base: { schema: "public", name: "orders", alias: "orders" },
				joins: [
					{
						schema: "sales",
						name: "Customers",
						alias: "c",
						type: "LEFT",
						on: {
							left: { source: "orders", column: "customer_id" },
							right: { source: "c", column: "id" },
						},
					},
				],
				columns: [
					{ ref: { source: "c", column: "name" }, aggregate: "", alias: "" },
					{ ref: null, aggregate: "COUNT", alias: "orders" },
					{
						ref: { source: "orders", column: "total" },
						aggregate: "SUM",
						alias: "Revenue",
					},
				],
				filters: [
					{
						ref: { source: "orders", column: "status" },
						operator: "IN",
						value: "paid, shipped",
					},
					{
						ref: { source: "c", column: "email" },
						operator: "contains",
						value: "50%_off",
					},
					{
						ref: { source: "c", column: "deleted_at" },
						operator: "IS NULL",
						value: "",
					},
				],
				sort: [{ ref: { source: "c", column: "name" }, direction: "DESC" }],
				limit: "50",
			},
			postgresDialect,
		);
		expect(sql).toBe(
			[
				"SELECT c.name,",
				"       COUNT(*) AS orders,",
				'       SUM(orders.total) AS "Revenue"',
				"FROM orders",
				'LEFT JOIN sales."Customers" AS c ON orders.customer_id = c.id',
				"WHERE orders.status IN ('paid', 'shipped')",
				"  AND c.email::text ILIKE '%50\\%\\_off%'",
				"  AND c.deleted_at IS NULL",
				"GROUP BY c.name",
				"ORDER BY c.name DESC",
				"LIMIT 50;",
			].join("\n"),
		);
	});

	it("quotes values as literals", () => {
		const sql = buildQuerySql(
			{
				...emptyQuery(),
				base: { schema: "public", name: "t", alias: "t" },
				filters: [
					{
						ref: { source: "t", column: "a" },
						operator: "=",
						value: "x'; DROP TABLE t; --",
					},
				],
				limit: "",
			},
			postgresDialect,
		);
		expect(sql).toBe("SELECT *\nFROM t\nWHERE t.a = 'x''; DROP TABLE t; --';");
	});
});

describe("uniqueAlias", () => {
	it("adds a suffix for self-joins", () => {
		expect(uniqueAlias("users", ["users", "users_2"])).toBe("users_3");
		expect(uniqueAlias("orders", ["users"])).toBe("orders");
	});
});

describe("postgres changes", () => {
	it("checks every update and delete matched exactly one row", () => {
		const { sql } = postgresDialect.changes({ schema: "public", name: "t" }, [
			{ kind: "update", key: { id: "1" }, values: { name: "a" } },
			{ kind: "delete", key: { ctid: "(0,2)" } },
			{ kind: "insert", values: {} },
		]);
		expect(sql).toContain(
			`UPDATE "public"."t" SET "name" = 'a' WHERE "id" = '1';`,
		);
		expect(sql).toContain(
			`DELETE FROM "public"."t" WHERE ctid = '(0,2)'::tid;`,
		);
		expect(sql).toContain(`INSERT INTO "public"."t" DEFAULT VALUES;`);
		expect(sql.match(/IF oh_matched <> 1/g)).toHaveLength(2);
	});

	it("returns nothing when there are no changes", () => {
		expect(
			postgresDialect.changes({ schema: "public", name: "t" }, []).sql,
		).toBe("");
	});
});
