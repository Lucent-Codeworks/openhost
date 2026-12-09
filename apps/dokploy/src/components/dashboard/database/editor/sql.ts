import type { RouterOutputs } from "~/utils/api";

export type Catalog = RouterOutputs["databaseEditor"]["catalog"];
export type CatalogTable = Catalog["tables"][number];
export type CatalogColumn = Catalog["columns"][number];
export type CatalogConstraint = Catalog["constraints"][number];
export type CatalogIndex = Catalog["indexes"][number];
export type ScriptResult = RouterOutputs["databaseEditor"]["execute"];
export type StatementResult = ScriptResult["statements"][number];

export type TableRef = { schema: string; name: string };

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

/** A row key: column → value as text, or the physical `ctid` (Postgres). */
export type RowKey = Record<string, string | null>;

export type RowChange =
	| { kind: "update"; key: RowKey; values: Record<string, string | null> }
	| { kind: "insert"; values: Record<string, string | null> }
	| { kind: "delete"; key: RowKey };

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

/** Drops the client's severity prefix and PL/pgSQL context lines from an error. */
export const cleanError = (error: string) =>
	error
		.split("\n")
		.filter(
			(line) =>
				!line.startsWith("CONTEXT:  PL/pgSQL function inline_code_block"),
		)
		.join("\n")
		.replace(/^ERROR:\s+/, "")
		.replace(/^ERROR \d+ \(\w+\): /, "")
		.trim();
