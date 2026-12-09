import { randomBytes } from "node:crypto";
import { getServiceContainer } from "../docker/utils";
import { execInContainer } from "./container-exec";
import { parseCsv } from "./csv";
import { leadingKeyword, SqlSplitError, splitPostgresSql } from "./sql-split";

export class PostgresEditorError extends Error {}

export type PostgresTarget = {
	appName: string;
	serverId?: string | null;
	user: string;
	database: string;
};

export const pgIdent = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** A standard-conforming string literal; `standard_conforming_strings` is forced on. */
export const pgLiteral = (value: string) => `'${value.replaceAll("'", "''")}'`;

const pgTable = (schema: string, table: string) =>
	`${pgIdent(schema)}.${pgIdent(table)}`;

const SESSION_PRELUDE = "SET standard_conforming_strings = on;\n";

const findContainer = async (target: PostgresTarget) => {
	const container = await getServiceContainer(target.appName, target.serverId);
	if (!container) {
		throw new PostgresEditorError(
			"The database isn't running. Start or deploy it to use the editor.",
		);
	}
	return container.Id;
};

/**
 * Runs psql as the image's `postgres` user rather than root, falling back to
 * the default user for images that don't define one.
 */
const execPsql = async (
	target: PostgresTarget,
	options: Omit<
		Parameters<typeof execInContainer>[0],
		"containerId" | "serverId" | "user"
	>,
) => {
	const containerId = await findContainer(target);
	const base = { ...options, serverId: target.serverId, containerId };
	const result = await execInContainer({ ...base, user: "postgres" });
	if (
		result.exitCode !== 0 &&
		/unable to find user postgres/i.test(result.stderr)
	) {
		return execInContainer(base);
	}
	return result;
};

const cleanPsqlError = (stderr: string) =>
	stderr
		.split("\n")
		.map((line) => line.replace(/^psql:<stdin>:\d+: /, ""))
		.join("\n")
		.trim();

/** Runs one server-generated SELECT that returns a single JSON value. */
export const queryPostgresJson = async <T>(
	target: PostgresTarget,
	sql: string,
	{ timeoutMs = 30_000 }: { timeoutMs?: number } = {},
): Promise<T> => {
	const result = await execPsql(target, {
		args: [
			"psql",
			"-X",
			"-q",
			"-A",
			"-t",
			"-v",
			"ON_ERROR_STOP=1",
			"-U",
			target.user,
			"-d",
			target.database,
		],
		input: `${SESSION_PRELUDE}SET statement_timeout = ${timeoutMs};\n${sql};\n`,
		timeoutMs: timeoutMs + 15_000,
	});
	if (result.exitCode !== 0) {
		throw new PostgresEditorError(
			cleanPsqlError(result.stderr) || "The query failed.",
		);
	}
	const text = result.stdout.trim();
	if (!text) throw new PostgresEditorError("The query returned nothing.");
	return JSON.parse(text) as T;
};

const USER_SCHEMAS = `n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
	AND n.nspname NOT LIKE 'pg_temp_%' AND n.nspname NOT LIKE 'pg_toast_temp_%'`;

export type PgRelationKind = "r" | "p" | "v" | "m" | "f";

export type PgCatalog = {
	version: string;
	database: string;
	user: string;
	schemas: { name: string; owner: string }[];
	tables: {
		schema: string;
		name: string;
		kind: PgRelationKind;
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

const CATALOG_SQL = `SELECT json_build_object(
	'version', current_setting('server_version'),
	'database', current_database(),
	'user', current_user,
	'schemas', (
		SELECT coalesce(json_agg(json_build_object('name', n.nspname, 'owner', pg_get_userbyid(n.nspowner)) ORDER BY n.nspname), '[]')
		FROM pg_namespace n WHERE ${USER_SCHEMAS}
	),
	'tables', (
		SELECT coalesce(json_agg(json_build_object(
			'schema', n.nspname,
			'name', c.relname,
			'kind', c.relkind,
			'estimate', greatest(c.reltuples, 0)::bigint,
			'size', pg_total_relation_size(c.oid),
			'comment', obj_description(c.oid, 'pg_class'),
			'definition', CASE WHEN c.relkind IN ('v', 'm') THEN pg_get_viewdef(c.oid, true) END
		) ORDER BY n.nspname, c.relname), '[]')
		FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
		WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f') AND NOT c.relispartition AND ${USER_SCHEMAS}
	),
	'columns', (
		SELECT coalesce(json_agg(json_build_object(
			'schema', n.nspname,
			'table', c.relname,
			'name', a.attname,
			'position', a.attnum,
			'type', format_type(a.atttypid, a.atttypmod),
			'typeName', t.typname,
			'category', t.typcategory,
			'nullable', NOT a.attnotnull,
			'default', pg_get_expr(d.adbin, d.adrelid),
			'identity', a.attidentity,
			'generated', a.attgenerated,
			'comment', col_description(c.oid, a.attnum)
		) ORDER BY n.nspname, c.relname, a.attnum), '[]')
		FROM pg_attribute a
		JOIN pg_class c ON c.oid = a.attrelid
		JOIN pg_namespace n ON n.oid = c.relnamespace
		JOIN pg_type t ON t.oid = a.atttypid
		LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
		WHERE a.attnum > 0 AND NOT a.attisdropped
			AND c.relkind IN ('r', 'p', 'v', 'm', 'f') AND NOT c.relispartition AND ${USER_SCHEMAS}
	),
	'constraints', (
		SELECT coalesce(json_agg(json_build_object(
			'schema', n.nspname,
			'table', c.relname,
			'name', con.conname,
			'type', con.contype,
			'definition', pg_get_constraintdef(con.oid, true),
			'columns', (SELECT json_agg(a.attname ORDER BY k.ord) FROM unnest(con.conkey) WITH ORDINALITY k(attnum, ord) JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum),
			'refSchema', fn.nspname,
			'refTable', fc.relname,
			'refColumns', (SELECT json_agg(a.attname ORDER BY k.ord) FROM unnest(con.confkey) WITH ORDINALITY k(attnum, ord) JOIN pg_attribute a ON a.attrelid = con.confrelid AND a.attnum = k.attnum)
		) ORDER BY n.nspname, c.relname, con.conname), '[]')
		FROM pg_constraint con
		JOIN pg_class c ON c.oid = con.conrelid
		JOIN pg_namespace n ON n.oid = c.relnamespace
		LEFT JOIN pg_class fc ON fc.oid = con.confrelid
		LEFT JOIN pg_namespace fn ON fn.oid = fc.relnamespace
		WHERE NOT c.relispartition AND ${USER_SCHEMAS}
	),
	'indexes', (
		SELECT coalesce(json_agg(json_build_object(
			'schema', n.nspname,
			'table', c.relname,
			'name', i.relname,
			'definition', pg_get_indexdef(i.oid),
			'unique', x.indisunique,
			'primary', x.indisprimary,
			'size', pg_relation_size(i.oid)
		) ORDER BY n.nspname, c.relname, i.relname), '[]')
		FROM pg_index x
		JOIN pg_class i ON i.oid = x.indexrelid
		JOIN pg_class c ON c.oid = x.indrelid
		JOIN pg_namespace n ON n.oid = c.relnamespace
		WHERE NOT c.relispartition AND ${USER_SCHEMAS}
	),
	'enums', (
		SELECT coalesce(json_agg(json_build_object(
			'schema', n.nspname,
			'name', t.typname,
			'values', (SELECT json_agg(e.enumlabel ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid = t.oid)
		) ORDER BY n.nspname, t.typname), '[]')
		FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
		WHERE t.typtype = 'e' AND ${USER_SCHEMAS}
	),
	'extensions', (
		SELECT coalesce(json_agg(json_build_object('name', e.extname, 'version', e.extversion, 'schema', n.nspname) ORDER BY e.extname), '[]')
		FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
	)
)`;

export const getPostgresCatalog = (target: PostgresTarget) =>
	queryPostgresJson<PgCatalog>(target, CATALOG_SQL);

export type PgDatabase = {
	name: string;
	owner: string;
	size: number;
	encoding: string;
};

export const listPostgresDatabases = (target: PostgresTarget) =>
	queryPostgresJson<PgDatabase[]>(
		target,
		`SELECT coalesce(json_agg(json_build_object(
			'name', d.datname,
			'owner', pg_get_userbyid(d.datdba),
			'size', CASE WHEN has_database_privilege(d.oid, 'CONNECT') THEN pg_database_size(d.oid) ELSE 0 END,
			'encoding', pg_encoding_to_char(d.encoding)
		) ORDER BY d.datname), '[]')
		FROM pg_database d WHERE NOT d.datistemplate`,
	);

export const PG_FILTER_OPERATORS = [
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

export type PgFilterOperator = (typeof PG_FILTER_OPERATORS)[number];

export type PgRowsQuery = {
	schema: string;
	table: string;
	columns: string[];
	/** Adds the physical row id, for editing tables without a primary key. */
	withCtid: boolean;
	filters: { column: string; operator: PgFilterOperator; value?: string }[];
	/** Whether rows must match every filter or any of them. */
	match?: "all" | "any";
	sort: { column: string; direction: "asc" | "desc" }[];
	limit: number;
	offset: number;
};

const likeEscape = (value: string) => value.replace(/[\\%_]/g, "\\$&");

const filterSql = ({
	column,
	operator,
	value = "",
}: PgRowsQuery["filters"][number]) => {
	const col = pgIdent(column);
	const text = `${col}::text`;
	switch (operator) {
		case "isNull":
			return `${col} IS NULL`;
		case "isNotNull":
			return `${col} IS NOT NULL`;
		case "contains":
			return `${text} ILIKE ${pgLiteral(`%${likeEscape(value)}%`)}`;
		case "notContains":
			return `${text} NOT ILIKE ${pgLiteral(`%${likeEscape(value)}%`)}`;
		case "startsWith":
			return `${text} ILIKE ${pgLiteral(`${likeEscape(value)}%`)}`;
		case "endsWith":
			return `${text} ILIKE ${pgLiteral(`%${likeEscape(value)}`)}`;
		case "like":
			return `${text} LIKE ${pgLiteral(value)}`;
		case "ilike":
			return `${text} ILIKE ${pgLiteral(value)}`;
		case "in": {
			const items = value
				.split(",")
				.map((item) => item.trim())
				.filter(Boolean);
			if (items.length === 0) return "false";
			return `${text} IN (${items.map(pgLiteral).join(", ")})`;
		}
		default:
			return `${col} ${operator} ${pgLiteral(value)}`;
	}
};

export const buildRowsWhere = (
	filters: PgRowsQuery["filters"],
	match: PgRowsQuery["match"] = "all",
) =>
	filters.length > 0
		? `WHERE ${filters.map((f) => `(${filterSql(f)})`).join(match === "any" ? " OR " : " AND ")}`
		: "";

const COUNT_CAP = 100_000;

export type PgRowsResult = {
	rows: (string | null)[][];
	/** Matching rows, capped at `countCap`. */
	total: number;
	countCap: number;
};

/**
 * Pages through a table with every value as text, so bigints and numerics
 * keep full precision and edits round-trip exactly. With `withCtid`, the ctid
 * is the last element of each row.
 */
export const getPostgresRows = async (
	target: PostgresTarget,
	query: PgRowsQuery,
): Promise<PgRowsResult> => {
	const from = pgTable(query.schema, query.table);
	const where = buildRowsWhere(query.filters, query.match);
	const values = [
		...query.columns.map((column) => `${pgIdent(column)}::text`),
		...(query.withCtid ? ["ctid::text"] : []),
	];
	const order =
		query.sort.length > 0
			? `ORDER BY ${query.sort
					.map(
						(s) =>
							`${pgIdent(s.column)} ${s.direction === "desc" ? "DESC" : "ASC"} NULLS LAST`,
					)
					.join(", ")}`
			: "";
	const result = await queryPostgresJson<{
		rows: (string | null)[][];
		total: number;
	}>(
		target,
		`SELECT json_build_object(
			'rows', (SELECT coalesce(json_agg(r.v), '[]') FROM (
				SELECT ARRAY[${values.length > 0 ? values.join(", ") : ""}]::text[] AS v
				FROM ${from} ${where} ${order}
				LIMIT ${query.limit} OFFSET ${query.offset}
			) r),
			'total', (SELECT count(*) FROM (SELECT 1 FROM ${from} ${where} LIMIT ${COUNT_CAP}) c)
		)`,
	);
	return { ...result, countCap: COUNT_CAP };
};

export type PgStatementResult = {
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

export type PgScriptResult = {
	statements: PgStatementResult[];
	/** NOTICE / WARNING output and errors that belong to no statement. */
	messages: string;
	/** True when a transactional run failed and its earlier changes were undone. */
	rolledBack: boolean;
	outputTruncated: boolean;
};

const TAG =
	/^(INSERT \d+ \d+|UPDATE \d+|DELETE \d+|MERGE \d+|SELECT \d+|COPY \d+|MOVE \d+|FETCH \d+|[A-Z][A-Z ]*[A-Z])$/;

const ROW_RETURNING = new Set(["SELECT", "VALUES", "TABLE", "SHOW", "EXPLAIN"]);

const parseBlock = (block: string, sql: string) => {
	const lines = block.split("\n");
	while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
	let durationMs: number | null = null;
	const timing = /^Time: ([\d.]+) ms/.exec(lines[lines.length - 1] ?? "");
	if (timing) {
		durationMs = Number(timing[1]);
		lines.pop();
	}
	const records = parseCsv(lines.join("\n"));
	let command: string | null = null;
	const keyword = leadingKeyword(sql);
	const last = records[records.length - 1];
	const lastValue = last?.length === 1 ? (last[0] ?? "") : null;
	// psql prints a command tag after every statement except plain queries,
	// so the last line is a tag unless the statement returns rows. A CTE may
	// end in either; SELECT INTO prints only "SELECT n".
	const isTag =
		lastValue !== null &&
		(keyword === "WITH"
			? /^(INSERT \d+ \d+|UPDATE \d+|DELETE \d+|MERGE \d+)$/.test(lastValue)
			: ROW_RETURNING.has(keyword)
				? records.length === 1 && /^SELECT \d+$/.test(lastValue)
				: TAG.test(lastValue));
	if (isTag) {
		command = lastValue;
		records.pop();
	}
	const [header, ...rows] = records;
	return { command, columns: header ?? [], rows, durationMs };
};

/**
 * Runs user SQL statement by statement in one psql session and returns each
 * statement's result set or command tag.
 */
export const runPostgresScript = async (
	target: PostgresTarget,
	sql: string,
	{
		transaction = false,
		maxRows = 1000,
		timeoutMs = 60_000,
	}: { transaction?: boolean; maxRows?: number; timeoutMs?: number } = {},
): Promise<PgScriptResult> => {
	let statements: ReturnType<typeof splitPostgresSql>;
	try {
		statements = splitPostgresSql(sql);
	} catch (error) {
		if (error instanceof SqlSplitError) {
			throw new PostgresEditorError(error.message);
		}
		throw error;
	}
	if (statements.length === 0) {
		throw new PostgresEditorError("There's no SQL to run.");
	}
	for (const statement of statements) {
		if (/\bFROM\s+STDIN\b/i.test(statement.sql)) {
			throw new PostgresEditorError(
				"COPY ... FROM STDIN isn't supported here. Use INSERT statements instead.",
			);
		}
	}

	const token = `@@oh-${randomBytes(8).toString("hex")}`;
	const nullToken = `${token}-null`;
	const script = [
		SESSION_PRELUDE,
		`SET statement_timeout = ${timeoutMs};`,
		"\\timing on",
		...statements.flatMap((statement, index) => [
			`\\echo ${token}:B:${index}`,
			`${statement.sql}\n;`,
			`\\echo ${token}:E:${index}`,
		]),
		"",
	].join("\n");

	const result = await execPsql(target, {
		args: [
			"psql",
			"-X",
			"-v",
			"ON_ERROR_STOP=1",
			"--csv",
			"-P",
			`null=${nullToken}`,
			"-P",
			"footer=off",
			...(transaction ? ["-1"] : []),
			"-U",
			target.user,
			"-d",
			target.database,
		],
		input: script,
		timeoutMs: timeoutMs + 15_000,
	});

	const blocks = new Map<number, { text: string; ended: boolean }>();
	let current: number | null = null;
	let buffer: string[] = [];
	for (const line of result.stdout.split("\n")) {
		if (line.startsWith(`${token}:`)) {
			const [, kind, index] = line.split(":");
			if (kind === "B") {
				current = Number(index);
				buffer = [];
			} else if (kind === "E" && current !== null) {
				blocks.set(current, { text: buffer.join("\n"), ended: true });
				current = null;
			}
			continue;
		}
		if (current !== null) buffer.push(line);
	}
	if (current !== null) {
		blocks.set(current, { text: buffer.join("\n"), ended: false });
	}

	const failed = result.exitCode !== 0;
	const stderr = cleanPsqlError(result.stderr);
	const errorAt = failed ? stderr.search(/^(ERROR|FATAL|psql):/m) : -1;
	const notices = errorAt === -1 ? stderr : stderr.slice(0, errorAt).trim();
	const errorText = errorAt === -1 ? stderr : stderr.slice(errorAt);
	let errorAttached = false;

	const results: PgStatementResult[] = statements.map((statement, index) => {
		const block = blocks.get(index);
		const base = {
			sql: statement.sql,
			line: statement.line,
			command: null,
			columns: [],
			rows: [],
			rowCount: 0,
			truncated: false,
			durationMs: null,
			error: null,
		};
		if (!block) return { ...base, status: "skipped" as const };
		if (!block.ended && failed) {
			errorAttached = true;
			return {
				...base,
				status: "error" as const,
				error: errorText || "The statement failed.",
			};
		}
		const parsed = parseBlock(block.text, statement.sql);
		const rows = parsed.rows.map((row) =>
			row.map((value) => (value === nullToken ? null : value)),
		);
		const tagCount = /(\d+)$/.exec(parsed.command ?? "")?.[1];
		return {
			...base,
			status: "success" as const,
			command: parsed.command,
			columns: parsed.columns,
			rows: rows.slice(0, maxRows),
			rowCount: tagCount !== undefined ? Number(tagCount) : rows.length,
			truncated: rows.length > maxRows,
			durationMs: parsed.durationMs,
		};
	});

	return {
		statements: results,
		messages: errorAttached ? notices : stderr,
		rolledBack: transaction && failed,
		outputTruncated: result.truncated,
	};
};
