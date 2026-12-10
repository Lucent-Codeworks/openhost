/** Shapes every engine's editor returns, so one UI serves them all. */

/** A problem worth showing the user as is (bad SQL, database not running). */
export class DatabaseEditorError extends Error {}

export type EditorRelationKind = "r" | "p" | "v" | "m" | "f";

export type EditorCatalog = {
	version: string;
	database: string;
	user: string;
	schemas: { name: string; owner: string }[];
	tables: {
		schema: string;
		name: string;
		kind: EditorRelationKind;
		estimate: number;
		size: number;
		comment: string | null;
		definition: string | null;
	}[];
	columns: {
		schema: string;
		table: string;
		name: string;
		position: number;
		type: string;
		typeName: string;
		category: string;
		nullable: boolean;
		default: string | null;
		identity: "" | "a" | "d";
		generated: "" | "s" | "v";
		comment: string | null;
	}[];
	constraints: {
		schema: string;
		table: string;
		name: string;
		type: "p" | "f" | "u" | "c" | "x" | "t" | "n";
		definition: string;
		columns: string[] | null;
		refSchema: string | null;
		refTable: string | null;
		refColumns: string[] | null;
	}[];
	indexes: {
		schema: string;
		table: string;
		name: string;
		definition: string;
		unique: boolean;
		primary: boolean;
		size: number;
	}[];
	enums: { schema: string; name: string; values: string[] }[];
	extensions: { name: string; version: string; schema: string }[];
};

export const EDITOR_FILTER_OPERATORS = [
	"=",
	"<>",
	"<",
	"<=",
	">",
	">=",
	"contains",
	"notContains",
	"startsWith",
	"endsWith",
	"like",
	"ilike",
	"in",
	"isNull",
	"isNotNull",
] as const;

export type EditorFilterOperator = (typeof EDITOR_FILTER_OPERATORS)[number];

export type EditorRowsQuery = {
	schema: string;
	table: string;
	columns: string[];
	/** Adds the physical row id (Postgres only), for editing tables without a primary key. */
	withCtid: boolean;
	/** Columns read as hex because their bytes aren't text (MySQL binary types). */
	hexColumns?: string[];
	filters: { column: string; operator: EditorFilterOperator; value?: string }[];
	/** Whether rows must match every filter or any of them. */
	match?: "all" | "any";
	sort: { column: string; direction: "asc" | "desc" }[];
	limit: number;
	offset: number;
};

export type EditorRowsResult = {
	rows: (string | null)[][];
	/** Matching rows, capped at `countCap`. */
	total: number;
	countCap: number;
};

export type EditorStatementResult = {
	sql: string;
	line: number;
	status: "success" | "error" | "skipped";
	command: string | null;
	columns: string[];
	rows: (string | null)[][];
	rowCount: number;
	truncated: boolean;
	durationMs: number | null;
	error: string | null;
};

export type EditorScriptResult = {
	statements: EditorStatementResult[];
	/** NOTICE / WARNING output and errors that belong to no statement. */
	messages: string;
	/** True when a transactional run failed and its earlier changes were undone. */
	rolledBack: boolean;
	outputTruncated: boolean;
};

/** Row counts stop here so counting a huge table stays cheap. */
export const COUNT_CAP = 100_000;
