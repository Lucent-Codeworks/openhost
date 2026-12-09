import { PostgreSQL } from "@codemirror/lang-sql";
import { type Dialect, prettyWith, randomSuffix } from "./dialect";
import type { ColumnDraft, RowKey, TableRef } from "./sql";

const ident = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** A literal for a server with `standard_conforming_strings` on (the default). */
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

const qualified = ({ schema, name }: TableRef) =>
	`${ident(schema)}.${ident(name)}`;

const RESERVED = new Set(
	"ALL ANALYSE ANALYZE AND ANY ARRAY AS ASC ASYMMETRIC AUTHORIZATION BINARY BOTH CASE CAST CHECK COLLATE COLLATION COLUMN CONCURRENTLY CONSTRAINT CREATE CROSS CURRENT_CATALOG CURRENT_DATE CURRENT_ROLE CURRENT_SCHEMA CURRENT_TIME CURRENT_TIMESTAMP CURRENT_USER DEFAULT DEFERRABLE DESC DISTINCT DO ELSE END EXCEPT FALSE FETCH FOR FOREIGN FREEZE FROM FULL GRANT GROUP HAVING ILIKE IN INITIALLY INNER INTERSECT INTO IS ISNULL JOIN LATERAL LEADING LEFT LIKE LIMIT LOCALTIME LOCALTIMESTAMP NATURAL NOT NOTNULL NULL OFFSET ON ONLY OR ORDER OUTER OVERLAPS PLACING PRIMARY REFERENCES RETURNING RIGHT SELECT SESSION_USER SIMILAR SOME SYMMETRIC SYSTEM_USER TABLE TABLESAMPLE THEN TO TRAILING TRUE UNION UNIQUE USER USING VARIADIC VERBOSE WHEN WHERE WINDOW WITH".split(
		" ",
	),
);

const prettyIdent = prettyWith(RESERVED, ident);

const prettyQualified = ({ schema, name }: TableRef) =>
	schema === "public"
		? prettyIdent(name)
		: `${prettyIdent(schema)}.${prettyIdent(name)}`;

const keyPredicate = (key: RowKey) =>
	Object.entries(key)
		.map(([column, value]) =>
			column === "ctid"
				? `ctid = ${literal(value ?? "")}::tid`
				: value === null
					? `${ident(column)} IS NULL`
					: `${ident(column)} = ${literal(value)}`,
		)
		.join(" AND ");

const valueSql = (value: string | null) =>
	value === null ? "NULL" : literal(value);

export const describeKey = (key: RowKey) =>
	Object.entries(key)
		.map(([column, value]) => `${column} = ${value ?? "NULL"}`)
		.join(", ");

const relationKeyword = (kind: string) =>
	kind === "v"
		? "VIEW"
		: kind === "m"
			? "MATERIALIZED VIEW"
			: kind === "f"
				? "FOREIGN TABLE"
				: "TABLE";

const columnDefinition = (c: ColumnDraft) => {
	const parts = [prettyIdent(c.name.trim()), c.type.trim() || "text"];
	if (!c.nullable && !c.primaryKey) parts.push("NOT NULL");
	if (c.default.trim()) parts.push(`DEFAULT ${c.default.trim()}`);
	if (c.unique && !c.primaryKey) parts.push("UNIQUE");
	return parts.join(" ");
};

export const postgresDialect: Dialect = {
	engine: "postgres",
	label: "PostgreSQL",
	codemirror: PostgreSQL,
	schemasAreDatabases: false,
	schemaNoun: "schema",
	defaultSchema: (catalog) =>
		catalog?.schemas.some((s) => s.name === "public")
			? "public"
			: (catalog?.schemas[0]?.name ?? "public"),

	ident,
	literal,
	prettyIdent,
	prettyQualified,
	asText: (expr) => `${expr}::text`,
	ilike: "ILIKE",

	commonTypes: [
		"bigint",
		"integer",
		"smallint",
		"numeric",
		"real",
		"double precision",
		"text",
		"varchar(255)",
		"char(1)",
		"boolean",
		"uuid",
		"jsonb",
		"json",
		"timestamptz",
		"timestamp",
		"date",
		"time",
		"interval",
		"bytea",
		"inet",
		"text[]",
		"integer[]",
		"bigint GENERATED ALWAYS AS IDENTITY",
	],
	starterColumns: () => [
		{
			name: "id",
			type: "bigint GENERATED ALWAYS AS IDENTITY",
			nullable: false,
			default: "",
			primaryKey: true,
			unique: false,
		},
		{
			name: "name",
			type: "text",
			nullable: true,
			default: "",
			primaryKey: false,
			unique: false,
		},
		{
			name: "created_at",
			type: "timestamptz",
			nullable: false,
			default: "now()",
			primaryKey: false,
			unique: false,
		},
	],
	numericType: /int|serial|numeric|real|double|money/,
	isBinaryType: () => false,
	canEditWithoutPrimaryKey: true,
	hasMaterializedViews: true,
	supportsCascade: true,
	supportsViewComments: true,
	indexMethods: ["btree", "hash", "gin", "gist", "brin"],
	supportsConcurrentIndex: true,
	supportsPartialIndex: true,
	referentialActions: [
		"NO ACTION",
		"RESTRICT",
		"CASCADE",
		"SET NULL",
		"SET DEFAULT",
	],

	// One DO block makes the save atomic, and it fails if a row changed or was
	// deleted since it was loaded instead of silently touching nothing.
	changes: (table, changes) => {
		const target = qualified(table);
		const lines: string[] = [];
		const check = (key: RowKey, verb: string) => {
			lines.push("  GET DIAGNOSTICS oh_matched = ROW_COUNT;");
			lines.push(
				`  IF oh_matched <> 1 THEN RAISE EXCEPTION ${literal(
					`Couldn't ${verb} the row where ${describeKey(key).replaceAll("%", "%%")}: it changed or was deleted since it was loaded (matched % rows). Reload and try again.`,
				)}, oh_matched; END IF;`,
			);
		};
		for (const change of changes) {
			if (change.kind === "update") {
				const sets = Object.entries(change.values)
					.map(([column, value]) => `${ident(column)} = ${valueSql(value)}`)
					.join(", ");
				if (!sets) continue;
				lines.push(
					`  UPDATE ${target} SET ${sets} WHERE ${keyPredicate(change.key)};`,
				);
				check(change.key, "update");
			} else if (change.kind === "delete") {
				lines.push(
					`  DELETE FROM ${target} WHERE ${keyPredicate(change.key)};`,
				);
				check(change.key, "delete");
			} else {
				const entries = Object.entries(change.values);
				lines.push(
					entries.length === 0
						? `  INSERT INTO ${target} DEFAULT VALUES;`
						: `  INSERT INTO ${target} (${entries.map(([c]) => ident(c)).join(", ")}) VALUES (${entries.map(([, v]) => valueSql(v)).join(", ")});`,
				);
			}
		}
		if (lines.length === 0) return { sql: "", continueOnError: false };
		// use_column: a table column that shares the counter's name must not be
		// read as the variable.
		const body = `\n#variable_conflict use_column\nDECLARE oh_matched integer;\nBEGIN\n${lines.join("\n")}\nEND\n`;
		let tag = "";
		do {
			tag = `$oh_${randomSuffix()}$`;
		} while (body.includes(tag));
		return { sql: `DO ${tag}${body}${tag}`, continueOnError: false };
	},

	createTable: (table, columns) => {
		const defs = columns
			.filter((c) => c.name.trim())
			.map((c) => `  ${columnDefinition(c)}`);
		const pk = columns.filter((c) => c.primaryKey && c.name.trim());
		if (pk.length > 0) {
			defs.push(
				`  PRIMARY KEY (${pk.map((c) => prettyIdent(c.name.trim())).join(", ")})`,
			);
		}
		return `CREATE TABLE ${prettyQualified(table)} (\n${defs.join(",\n")}\n);`;
	},
	addColumn: (table, column) =>
		[
			`ALTER TABLE ${prettyQualified(table)} ADD COLUMN ${columnDefinition({ ...column, primaryKey: false })};`,
			column.comment.trim()
				? `COMMENT ON COLUMN ${prettyQualified(table)}.${prettyIdent(column.name.trim())} IS ${literal(column.comment.trim())};`
				: "",
		]
			.filter(Boolean)
			.join("\n"),
	alterColumn: (table, before, after) => {
		const t = prettyQualified(table);
		const statements: string[] = [];
		let name = before.name;
		const nextName = after.name.trim();
		if (nextName && nextName !== before.name) {
			statements.push(
				`ALTER TABLE ${t} RENAME COLUMN ${prettyIdent(before.name)} TO ${prettyIdent(nextName)};`,
			);
			name = nextName;
		}
		const col = prettyIdent(name);
		const nextType = after.type.trim();
		if (nextType && nextType !== before.type) {
			statements.push(
				`ALTER TABLE ${t} ALTER COLUMN ${col} TYPE ${nextType} USING ${col}::${nextType};`,
			);
		}
		const nextDefault = after.default.trim();
		if (nextDefault !== (before.default ?? "")) {
			statements.push(
				nextDefault
					? `ALTER TABLE ${t} ALTER COLUMN ${col} SET DEFAULT ${nextDefault};`
					: `ALTER TABLE ${t} ALTER COLUMN ${col} DROP DEFAULT;`,
			);
		}
		if (after.nullable !== before.nullable) {
			statements.push(
				`ALTER TABLE ${t} ALTER COLUMN ${col} ${after.nullable ? "DROP" : "SET"} NOT NULL;`,
			);
		}
		if (after.comment.trim() !== (before.comment ?? "")) {
			statements.push(
				`COMMENT ON COLUMN ${t}.${col} IS ${after.comment.trim() ? literal(after.comment.trim()) : "NULL"};`,
			);
		}
		return statements.join("\n");
	},
	dropColumn: (table, column) =>
		`ALTER TABLE ${prettyQualified(table)} DROP COLUMN ${prettyIdent(column)};`,
	dropConstraint: (table, constraint) =>
		`ALTER TABLE ${prettyQualified(table)} DROP CONSTRAINT ${prettyIdent(constraint.name)};`,
	createIndex: (index) =>
		`CREATE ${index.unique ? "UNIQUE " : ""}INDEX ${index.concurrently ? "CONCURRENTLY " : ""}${index.name.trim() ? `${prettyIdent(index.name.trim())} ` : ""}ON ${prettyQualified(index.table)}${index.method !== "btree" ? ` USING ${index.method}` : ""} (${index.columns.map(prettyIdent).join(", ")})${index.where.trim() ? ` WHERE ${index.where.trim()}` : ""};`,
	dropIndex: (index) =>
		`DROP INDEX ${prettyIdent(index.schema)}.${prettyIdent(index.name)};`,

	createSchema: (name) => `CREATE SCHEMA ${prettyIdent(name)};`,
	dropSchema: (name, cascade) =>
		`DROP SCHEMA ${prettyIdent(name)}${cascade ? " CASCADE" : ""};`,
	renameRelation: (table, kind, name) =>
		`ALTER ${relationKeyword(kind)} ${prettyQualified(table)} RENAME TO ${prettyIdent(name)};`,
	truncate: (table, cascade) =>
		`TRUNCATE TABLE ${prettyQualified(table)} RESTART IDENTITY${cascade ? " CASCADE" : ""};`,
	dropRelation: (table, kind, cascade) =>
		`DROP ${relationKeyword(kind)} ${prettyQualified(table)}${cascade ? " CASCADE" : ""};`,
	commentRelation: (table, kind, comment) =>
		`COMMENT ON ${relationKeyword(kind)} ${prettyQualified(table)} IS ${comment.trim() ? literal(comment.trim()) : "NULL"};`,
	// Materialized views have no CREATE OR REPLACE.
	replaceView: (table, kind, definition) =>
		kind === "m"
			? `DROP MATERIALIZED VIEW ${prettyQualified(table)};\nCREATE MATERIALIZED VIEW ${prettyQualified(table)} AS\n${definition}`
			: `CREATE OR REPLACE VIEW ${prettyQualified(table)} AS\n${definition}`,
};
