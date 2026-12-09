import type { RouterOutputs } from "~/utils/api";

export type Catalog = RouterOutputs["postgresEditor"]["catalog"];
export type CatalogTable = Catalog["tables"][number];
export type CatalogColumn = Catalog["columns"][number];
export type CatalogConstraint = Catalog["constraints"][number];
export type CatalogIndex = Catalog["indexes"][number];
export type ScriptResult = RouterOutputs["postgresEditor"]["execute"];
export type StatementResult = ScriptResult["statements"][number];

export type TableRef = { schema: string; name: string };

export const ident = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** A literal for a server with `standard_conforming_strings` on (the default). */
export const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

export const qualified = ({ schema, name }: TableRef) =>
	`${ident(schema)}.${ident(name)}`;

/** Leaves simple lower-case names bare so generated SQL reads naturally. */
export const prettyIdent = (name: string) =>
	/^[a-z_][a-z0-9_]*$/.test(name) && !RESERVED.has(name.toUpperCase())
		? name
		: ident(name);

export const prettyQualified = ({ schema, name }: TableRef) =>
	schema === "public"
		? prettyIdent(name)
		: `${prettyIdent(schema)}.${prettyIdent(name)}`;

const RESERVED = new Set(
	"ALL ANALYSE ANALYZE AND ANY ARRAY AS ASC ASYMMETRIC AUTHORIZATION BINARY BOTH CASE CAST CHECK COLLATE COLLATION COLUMN CONCURRENTLY CONSTRAINT CREATE CROSS CURRENT_CATALOG CURRENT_DATE CURRENT_ROLE CURRENT_SCHEMA CURRENT_TIME CURRENT_TIMESTAMP CURRENT_USER DEFAULT DEFERRABLE DESC DISTINCT DO ELSE END EXCEPT FALSE FETCH FOR FOREIGN FREEZE FROM FULL GRANT GROUP HAVING ILIKE IN INITIALLY INNER INTERSECT INTO IS ISNULL JOIN LATERAL LEADING LEFT LIKE LIMIT LOCALTIME LOCALTIMESTAMP NATURAL NOT NOTNULL NULL OFFSET ON ONLY OR ORDER OUTER OVERLAPS PLACING PRIMARY REFERENCES RETURNING RIGHT SELECT SESSION_USER SIMILAR SOME SYMMETRIC SYSTEM_USER TABLE TABLESAMPLE THEN TO TRAILING TRUE UNION UNIQUE USER USING VARIADIC VERBOSE WHEN WHERE WINDOW WITH".split(
		" ",
	),
);

export const tableKey = ({ schema, name }: TableRef) => `${schema}.${name}`;

export const columnsOf = (catalog: Catalog | undefined, table: TableRef) =>
	(catalog?.columns ?? []).filter(
		(c) => c.schema === table.schema && c.table === table.name,
	);

export const constraintsOf = (catalog: Catalog | undefined, table: TableRef) =>
	(catalog?.constraints ?? []).filter(
		(c) => c.schema === table.schema && c.table === table.name,
	);

export const indexesOf = (catalog: Catalog | undefined, table: TableRef) =>
	(catalog?.indexes ?? []).filter(
		(i) => i.schema === table.schema && i.table === table.name,
	);

export const primaryKeyOf = (catalog: Catalog | undefined, table: TableRef) =>
	constraintsOf(catalog, table).find((c) => c.type === "p")?.columns ?? [];

export const COMMON_TYPES = [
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
];

/** A row key: column → value as text, or the physical `ctid`. */
export type RowKey = Record<string, string | null>;

export type RowChange =
	| { kind: "update"; key: RowKey; values: Record<string, string | null> }
	| { kind: "insert"; values: Record<string, string | null> }
	| { kind: "delete"; key: RowKey };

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

const describeKey = (key: RowKey) =>
	Object.entries(key)
		.map(([column, value]) => `${column} = ${value ?? "NULL"}`)
		.join(", ");

const randomTag = (body: string) => {
	let tag = "";
	do {
		tag = `$oh_${Math.random().toString(36).slice(2, 8)}$`;
	} while (body.includes(tag));
	return tag;
};

/**
 * Turns pending grid edits into one DO block, so the whole save is atomic
 * and fails if a row was changed or deleted since it was loaded instead of
 * silently touching nothing.
 */
export const changesToSql = (table: TableRef, changes: RowChange[]) => {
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
			lines.push(`  DELETE FROM ${target} WHERE ${keyPredicate(change.key)};`);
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
	if (lines.length === 0) return "";
	// use_column: a table column that shares the counter's name must not be
	// read as the variable.
	const body = `\n#variable_conflict use_column\nDECLARE oh_matched integer;\nBEGIN\n${lines.join("\n")}\nEND\n`;
	const tag = randomTag(body);
	return `DO ${tag}${body}${tag}`;
};

export type ColumnDraft = {
	name: string;
	type: string;
	nullable: boolean;
	default: string;
	primaryKey: boolean;
	unique: boolean;
};

export const emptyColumn = (): ColumnDraft => ({
	name: "",
	type: "text",
	nullable: true,
	default: "",
	primaryKey: false,
	unique: false,
});

export const createTableSql = (table: TableRef, columns: ColumnDraft[]) => {
	const defs = columns
		.filter((c) => c.name.trim())
		.map((c) => {
			const parts = [prettyIdent(c.name.trim()), c.type.trim() || "text"];
			if (!c.nullable && !c.primaryKey) parts.push("NOT NULL");
			if (c.default.trim()) parts.push(`DEFAULT ${c.default.trim()}`);
			if (c.unique && !c.primaryKey) parts.push("UNIQUE");
			return `  ${parts.join(" ")}`;
		});
	const pk = columns.filter((c) => c.primaryKey && c.name.trim());
	if (pk.length > 0) {
		defs.push(
			`  PRIMARY KEY (${pk.map((c) => prettyIdent(c.name.trim())).join(", ")})`,
		);
	}
	return `CREATE TABLE ${prettyQualified(table)} (\n${defs.join(",\n")}\n);`;
};

export const addColumnSql = (table: TableRef, column: ColumnDraft) => {
	const parts = [
		`ALTER TABLE ${prettyQualified(table)} ADD COLUMN ${prettyIdent(column.name.trim())} ${column.type.trim()}`,
	];
	if (!column.nullable) parts.push("NOT NULL");
	if (column.default.trim()) parts.push(`DEFAULT ${column.default.trim()}`);
	if (column.unique) parts.push("UNIQUE");
	return `${parts.join(" ")};`;
};

/** ALTER statements that turn `before` into `after`; empty when nothing changed. */
export const alterColumnSql = (
	table: TableRef,
	before: CatalogColumn,
	after: ColumnDraft & { comment: string },
) => {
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
};

export const formatBytes = (bytes: number) => {
	if (bytes < 1024) return `${bytes} B`;
	const units = ["KB", "MB", "GB", "TB"];
	let value = bytes / 1024;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
};

export const RELATION_KIND_LABEL: Record<string, string> = {
	r: "Table",
	p: "Partitioned table",
	v: "View",
	m: "Materialized view",
	f: "Foreign table",
};

export const isEditableKind = (kind: string) => kind === "r" || kind === "p";

/** Drops psql's severity prefix and PL/pgSQL context lines from an error. */
export const cleanError = (error: string) =>
	error
		.split("\n")
		.filter(
			(line) =>
				!line.startsWith("CONTEXT:  PL/pgSQL function inline_code_block"),
		)
		.join("\n")
		.replace(/^ERROR:\s+/, "")
		.trim();
