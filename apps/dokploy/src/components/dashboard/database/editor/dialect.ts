import type { SQLDialect } from "@codemirror/lang-sql";
import type {
	Catalog,
	CatalogColumn,
	CatalogConstraint,
	CatalogIndex,
	ColumnDraft,
	RowChange,
	TableRef,
} from "./sql";

export type Engine = "postgres" | "mysql" | "mariadb";

export type IndexDraft = {
	table: TableRef;
	name: string;
	columns: string[];
	method: string;
	unique: boolean;
	concurrently: boolean;
	where: string;
};

/** Everything the editor writes that differs between database engines. */
export type Dialect = {
	engine: Engine;
	label: string;
	codemirror: SQLDialect;
	/** MySQL and MariaDB call a schema a database; there's no level above it. */
	schemasAreDatabases: boolean;
	/** "schema" or "database", for labels. */
	schemaNoun: string;
	defaultSchema: (catalog: Catalog | undefined) => string;

	ident: (name: string) => string;
	literal: (value: string) => string;
	/** Leaves simple names unquoted so generated SQL reads naturally. */
	prettyIdent: (name: string) => string;
	prettyQualified: (table: TableRef) => string;
	/** An expression as text for LIKE matching, and the case-insensitive LIKE. */
	asText: (expr: string) => string;
	ilike: string;

	commonTypes: string[];
	starterColumns: () => ColumnDraft[];
	numericType: RegExp;
	/** Columns shown as hex and kept read-only because their bytes aren't text. */
	isBinaryType: (type: string) => boolean;
	/** Postgres can match rows without a primary key by their physical location. */
	canEditWithoutPrimaryKey: boolean;
	hasMaterializedViews: boolean;
	supportsCascade: boolean;
	supportsViewComments: boolean;
	indexMethods: string[];
	supportsConcurrentIndex: boolean;
	supportsPartialIndex: boolean;
	referentialActions: string[];

	/** Save SQL for grid edits, and whether the run must continue past a failure. */
	changes: (
		table: TableRef,
		changes: RowChange[],
	) => { sql: string; continueOnError: boolean };
	createTable: (table: TableRef, columns: ColumnDraft[]) => string;
	addColumn: (
		table: TableRef,
		column: ColumnDraft & { comment: string },
	) => string;
	alterColumn: (
		table: TableRef,
		before: CatalogColumn,
		after: ColumnDraft & { comment: string },
	) => string;
	dropColumn: (table: TableRef, column: string) => string;
	dropConstraint: (table: TableRef, constraint: CatalogConstraint) => string;
	createIndex: (index: IndexDraft) => string;
	dropIndex: (index: CatalogIndex) => string;

	createSchema: (name: string) => string;
	dropSchema: (name: string, cascade: boolean) => string;
	renameRelation: (table: TableRef, kind: string, name: string) => string;
	truncate: (table: TableRef, cascade: boolean) => string;
	dropRelation: (table: TableRef, kind: string, cascade: boolean) => string;
	commentRelation: (table: TableRef, kind: string, comment: string) => string;
	replaceView: (table: TableRef, kind: string, definition: string) => string;
};

/** Keeps a word unquoted when it's a plain lower-case name that isn't reserved. */
export const prettyWith =
	(reserved: Set<string>, quote: (name: string) => string) => (name: string) =>
		/^[a-z_][a-z0-9_]*$/.test(name) && !reserved.has(name.toUpperCase())
			? name
			: quote(name);

export const randomSuffix = () => Math.random().toString(36).slice(2, 8);
