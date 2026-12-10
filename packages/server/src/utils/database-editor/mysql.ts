import { randomBytes } from "node:crypto";
import { getServiceContainer } from "../docker/utils";
import { execInContainer } from "./container-exec";
import { splitMysqlSql, stripMysqlComments } from "./mysql-split";
import { parseMysqlXml, type XmlResultSet } from "./mysql-xml";
import { leadingKeyword, SqlSplitError } from "./sql-split";
import {
	COUNT_CAP,
	DatabaseEditorError,
	type EditorCatalog,
	type EditorRowsQuery,
	type EditorRowsResult,
	type EditorScriptResult,
	type EditorStatementResult,
} from "./types";

export class MysqlEditorError extends DatabaseEditorError {}

/** MySQL and MariaDB: a database is what the UI calls a schema. */
export type MysqlTarget = {
	appName: string;
	serverId?: string | null;
	password: string;
	/** The database unqualified names resolve against. */
	database: string;
};

export const myIdent = (name: string) => `\`${name.replaceAll("`", "``")}\``;

/** Assumes backslash escapes are on; every session turns off NO_BACKSLASH_ESCAPES. */
export const myLiteral = (value: string) =>
	`'${value.replaceAll("\\", "\\\\").replaceAll("'", "''").replaceAll("\0", "\\0")}'`;

const myTable = (schema: string, table: string) =>
	`${myIdent(schema)}.${myIdent(table)}`;

const SYSTEM_SCHEMAS = `('information_schema', 'mysql', 'performance_schema', 'sys')`;

// The password arrives as the first stdin line so it never shows up in a
// process list; the rest of stdin is the script. MariaDB 11 images only ship
// the `mariadb` binary, MySQL images only `mysql`.
const CLIENT = `IFS= read -r MYSQL_PWD; export MYSQL_PWD; if command -v mariadb >/dev/null 2>&1; then exec mariadb "$@"; else exec mysql "$@"; fi`;

const runClient = async (
	target: MysqlTarget,
	lines: string[],
	{
		force = false,
		timeoutMs = 60_000,
	}: { force?: boolean; timeoutMs?: number } = {},
) => {
	const container = await getServiceContainer(target.appName, target.serverId);
	if (!container) {
		throw new MysqlEditorError(
			"The database isn't running. Start or deploy it to use the editor.",
		);
	}
	const options = {
		serverId: target.serverId,
		containerId: container.Id,
		args: [
			"sh",
			"-c",
			CLIENT,
			"sh",
			"--xml",
			"--binary-mode",
			"--comments",
			"--default-character-set=utf8mb4",
			"--user=root",
			`--database=${target.database}`,
			...(force ? ["--force"] : []),
		],
		input: `${target.password}\n${lines.join("\n")}\n`,
		timeoutMs: timeoutMs + 15_000,
	};
	const result = await execInContainer({ ...options, user: "mysql" });
	if (
		result.exitCode !== 0 &&
		/unable to find user mysql/i.test(result.stderr)
	) {
		return execInContainer(options);
	}
	return result;
};

type ClientError = { line: number | null; message: string };

const parseErrors = (stderr: string): ClientError[] =>
	[
		...stderr.matchAll(
			/^ERROR (\d+)(?: \(([0-9A-Z]+)\))?(?: at line (\d+))?[^:]*: (.*)$/gm,
		),
	].map((m) => ({
		line: m[3] ? Number(m[3]) : null,
		message: `ERROR ${m[1]}${m[2] ? ` (${m[2]})` : ""}: ${m[4]}`,
	}));

// MariaDB echoes a failed statement between dashed lines before the error.
const notices = (stderr: string) =>
	stderr
		.replace(/^-{5,}\n[\s\S]*?\n-{5,}$/gm, "")
		.split("\n")
		.filter(
			(line) =>
				line.trim() &&
				!line.startsWith("ERROR ") &&
				!/^-{5,}$/.test(line) &&
				!/Using a password on the command line/.test(line),
		)
		.join("\n")
		.trim();

// The client cuts delimiters at 15 characters.
const delimiterToken = () => `$$oh${randomBytes(4).toString("hex")}$$`;

const prelude = (delimiter: string) => [
	`delimiter ${delimiter}`,
	`SET NAMES utf8mb4 ${delimiter}`,
	`SET SESSION sql_mode = REPLACE(@@SESSION.sql_mode, 'NO_BACKSLASH_ESCAPES', '') ${delimiter}`,
];

/** Runs server-generated SELECTs and returns one result set per query. */
export const queryMysql = async (
	target: MysqlTarget,
	queries: string[],
): Promise<XmlResultSet[]> => {
	const delimiter = delimiterToken();
	const result = await runClient(target, [
		...prelude(delimiter),
		...queries.map((q) => `${q}\n${delimiter}`),
	]);
	if (result.exitCode !== 0) {
		const errors = parseErrors(result.stderr);
		throw new MysqlEditorError(
			errors[0]?.message ?? (result.stderr.trim() || "The query failed."),
		);
	}
	return parseMysqlXml(result.stdout);
};

const byKey = <T>(items: T[], key: (item: T) => string) => {
	const map = new Map<string, T[]>();
	for (const item of items) {
		const k = key(item);
		const list = map.get(k) ?? [];
		list.push(item);
		map.set(k, list);
	}
	return map;
};

const QUOTED_DEFAULT_TYPES =
	/char|text|enum|set|binary|blob|date|time|year|json/i;

/**
 * Normalizes COLUMN_DEFAULT to an SQL expression (MariaDB already returns
 * one) and appends any ON UPDATE clause, so restating the default in a
 * CHANGE COLUMN keeps it.
 */
const defaultExpression = (
	value: string | null,
	dataType: string,
	extra: string,
	mariadb: boolean,
) => {
	const onUpdate = /on update (\S+)/i.exec(extra)?.[1];
	const suffix = onUpdate ? ` ON UPDATE ${onUpdate}` : "";
	if (value === null || (mariadb && value === "NULL")) {
		return onUpdate ? `NULL${suffix}` : null;
	}
	if (
		mariadb ||
		/DEFAULT_GENERATED/i.test(extra) ||
		/^CURRENT_TIMESTAMP/i.test(value)
	) {
		return `${value}${suffix}`;
	}
	return `${QUOTED_DEFAULT_TYPES.test(dataType) ? myLiteral(value) : value}${suffix}`;
};

export const getMysqlCatalog = async (
	target: MysqlTarget,
): Promise<EditorCatalog> => {
	const [info, schemas, tables, columns, constraints, checks, indexes, sizes] =
		await queryMysql(target, [
			"SELECT VERSION() AS version, DATABASE() AS db, CURRENT_USER() AS user",
			`SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME NOT IN ${SYSTEM_SCHEMAS} ORDER BY 1`,
			`SELECT t.TABLE_SCHEMA, t.TABLE_NAME, t.TABLE_TYPE, COALESCE(t.TABLE_ROWS, 0), COALESCE(t.DATA_LENGTH, 0) + COALESCE(t.INDEX_LENGTH, 0), t.TABLE_COMMENT, v.VIEW_DEFINITION
				FROM information_schema.TABLES t
				LEFT JOIN information_schema.VIEWS v ON v.TABLE_SCHEMA = t.TABLE_SCHEMA AND v.TABLE_NAME = t.TABLE_NAME
				WHERE t.TABLE_SCHEMA NOT IN ${SYSTEM_SCHEMAS} AND t.TABLE_TYPE <> 'SEQUENCE'
				ORDER BY 1, 2`,
			`SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION, COLUMN_TYPE, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA, COLUMN_COMMENT, GENERATION_EXPRESSION
				FROM information_schema.COLUMNS
				WHERE TABLE_SCHEMA NOT IN ${SYSTEM_SCHEMAS}
				ORDER BY 1, 2, 4`,
			`SELECT tc.TABLE_SCHEMA, tc.TABLE_NAME, tc.CONSTRAINT_NAME, tc.CONSTRAINT_TYPE, k.COLUMN_NAME, k.REFERENCED_TABLE_SCHEMA, k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME, r.UPDATE_RULE, r.DELETE_RULE
				FROM information_schema.TABLE_CONSTRAINTS tc
				LEFT JOIN information_schema.KEY_COLUMN_USAGE k
					ON k.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA AND k.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
					AND k.TABLE_SCHEMA = tc.TABLE_SCHEMA AND k.TABLE_NAME = tc.TABLE_NAME
				LEFT JOIN information_schema.REFERENTIAL_CONSTRAINTS r
					ON r.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = tc.CONSTRAINT_NAME AND r.TABLE_NAME = tc.TABLE_NAME
				WHERE tc.TABLE_SCHEMA NOT IN ${SYSTEM_SCHEMAS}
				ORDER BY tc.TABLE_SCHEMA, tc.TABLE_NAME, tc.CONSTRAINT_NAME, k.ORDINAL_POSITION`,
			`SELECT CONSTRAINT_SCHEMA, CONSTRAINT_NAME, CHECK_CLAUSE FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA NOT IN ${SYSTEM_SCHEMAS}`,
			`SELECT TABLE_SCHEMA, TABLE_NAME, INDEX_NAME, NON_UNIQUE, COLUMN_NAME, SEQ_IN_INDEX, INDEX_TYPE, SUB_PART
				FROM information_schema.STATISTICS
				WHERE TABLE_SCHEMA NOT IN ${SYSTEM_SCHEMAS}
				ORDER BY 1, 2, 3, 6`,
			"SELECT database_name, table_name, index_name, stat_value * @@innodb_page_size FROM mysql.innodb_index_stats WHERE stat_name = 'size'",
		]);

	const [version = "", database = "", user = ""] = (info?.rows[0] ?? []).map(
		(v) => v ?? "",
	);
	const mariadb = /mariadb/i.test(version);
	const checkClauses = new Map(
		(checks?.rows ?? []).map(([schema, name, clause]) => [
			`${schema}.${name}`,
			clause ?? "",
		]),
	);
	const indexSizes = new Map(
		(sizes?.rows ?? []).map(([schema, table, index, size]) => [
			`${schema}.${table}.${index}`,
			Number(size ?? 0),
		]),
	);

	const constraintGroups = byKey(constraints?.rows ?? [], (r) =>
		[r[0], r[1], r[2]].join("\u0000"),
	);
	const indexGroups = byKey(indexes?.rows ?? [], (r) =>
		[r[0], r[1], r[2]].join("\u0000"),
	);

	return {
		version,
		database,
		user,
		schemas: (schemas?.rows ?? []).map(([name]) => ({
			name: name ?? "",
			owner: "",
		})),
		tables: (tables?.rows ?? []).map(
			([schema, name, type, estimate, size, comment, definition]) => ({
				schema: schema ?? "",
				name: name ?? "",
				kind: type === "VIEW" ? "v" : "r",
				estimate: Number(estimate ?? 0),
				size: Number(size ?? 0),
				comment: comment || null,
				definition: definition ?? null,
			}),
		),
		columns: (columns?.rows ?? []).map(
			([
				schema,
				table,
				name,
				position,
				columnType,
				dataType,
				nullable,
				def,
				extra,
				comment,
				generation,
			]) => {
				const generated =
					/GENERATED/i.test(extra ?? "") &&
					!/DEFAULT_GENERATED/i.test(extra ?? "");
				return {
					schema: schema ?? "",
					table: table ?? "",
					name: name ?? "",
					position: Number(position ?? 0),
					type: columnType ?? "",
					typeName: dataType ?? "",
					category: "",
					nullable: nullable === "YES",
					default: generated
						? (generation ?? null)
						: defaultExpression(
								def ?? null,
								dataType ?? "",
								extra ?? "",
								mariadb,
							),
					identity: /auto_increment/i.test(extra ?? "")
						? ("d" as const)
						: ("" as const),
					generated: generated
						? /STORED/i.test(extra ?? "")
							? ("s" as const)
							: ("v" as const)
						: ("" as const),
					comment: comment || null,
				};
			},
		),
		constraints: [...constraintGroups.values()].map((rows) => {
			const first = rows[0] ?? [];
			const [schema = "", table = "", name = "", type = ""] = first.map(
				(v) => v ?? "",
			);
			const cols = rows.flatMap((r) => (r[4] ? [r[4]] : []));
			const refCols = rows.flatMap((r) => (r[7] ? [r[7]] : []));
			const list = (names: string[]) => names.map(myIdent).join(", ");
			const code =
				type === "PRIMARY KEY"
					? "p"
					: type === "FOREIGN KEY"
						? "f"
						: type === "UNIQUE"
							? "u"
							: "c";
			const definition =
				code === "p"
					? `PRIMARY KEY (${list(cols)})`
					: code === "u"
						? `UNIQUE (${list(cols)})`
						: code === "f"
							? `FOREIGN KEY (${list(cols)}) REFERENCES ${myTable(first[5] ?? "", first[6] ?? "")} (${list(refCols)})${first[9] && first[9] !== "NO ACTION" && first[9] !== "RESTRICT" ? ` ON DELETE ${first[9]}` : ""}${first[8] && first[8] !== "NO ACTION" && first[8] !== "RESTRICT" ? ` ON UPDATE ${first[8]}` : ""}`
							: `CHECK (${checkClauses.get(`${schema}.${name}`) ?? ""})`;
			return {
				schema,
				table,
				name,
				type: code,
				definition,
				columns: cols.length > 0 ? cols : null,
				refSchema: first[5] ?? null,
				refTable: first[6] ?? null,
				refColumns: refCols.length > 0 ? refCols : null,
			};
		}),
		indexes: [...indexGroups.values()].map((rows) => {
			const first = rows[0] ?? [];
			const [schema = "", table = "", name = "", nonUnique = "1"] = first.map(
				(v) => v ?? "",
			);
			const method = first[6] ?? "BTREE";
			const parts = rows.map((r) =>
				r[4] ? `${myIdent(r[4])}${r[7] ? `(${r[7]})` : ""}` : "(expression)",
			);
			const unique = nonUnique === "0";
			const kind =
				method === "FULLTEXT"
					? "FULLTEXT "
					: method === "SPATIAL"
						? "SPATIAL "
						: unique
							? "UNIQUE "
							: "";
			return {
				schema,
				table,
				name,
				definition:
					name === "PRIMARY"
						? `PRIMARY KEY (${parts.join(", ")})`
						: `CREATE ${kind}INDEX ${myIdent(name)} ON ${myTable(schema, table)} (${parts.join(", ")})${kind ? "" : ` USING ${method}`}`,
				unique,
				primary: name === "PRIMARY",
				size: indexSizes.get(`${schema}.${table}.${name}`) ?? 0,
			};
		}),
		enums: [],
		extensions: [],
	};
};

export const listMysqlDatabases = async (target: MysqlTarget) => {
	const [result] = await queryMysql(target, [
		`SELECT s.SCHEMA_NAME, COALESCE(SUM(t.DATA_LENGTH + t.INDEX_LENGTH), 0), s.DEFAULT_CHARACTER_SET_NAME
			FROM information_schema.SCHEMATA s
			LEFT JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = s.SCHEMA_NAME
			WHERE s.SCHEMA_NAME NOT IN ${SYSTEM_SCHEMAS}
			GROUP BY s.SCHEMA_NAME, s.DEFAULT_CHARACTER_SET_NAME
			ORDER BY 1`,
	]);
	return (result?.rows ?? []).map(([name, size, encoding]) => ({
		name: name ?? "",
		owner: "",
		size: Number(size ?? 0),
		encoding: encoding ?? "",
	}));
};

const likeEscape = (value: string) => value.replace(/[\\%_]/g, "\\$&");

const filterSql = ({
	column,
	operator,
	value = "",
}: EditorRowsQuery["filters"][number]) => {
	const col = myIdent(column);
	const text = `CAST(${col} AS CHAR)`;
	switch (operator) {
		case "isNull":
			return `${col} IS NULL`;
		case "isNotNull":
			return `${col} IS NOT NULL`;
		case "contains":
			return `${text} LIKE ${myLiteral(`%${likeEscape(value)}%`)}`;
		case "notContains":
			return `${text} NOT LIKE ${myLiteral(`%${likeEscape(value)}%`)}`;
		case "startsWith":
			return `${text} LIKE ${myLiteral(`${likeEscape(value)}%`)}`;
		case "endsWith":
			return `${text} LIKE ${myLiteral(`%${likeEscape(value)}`)}`;
		case "like":
		case "ilike":
			return `${text} LIKE ${myLiteral(value)}`;
		case "in": {
			const items = value
				.split(",")
				.map((item) => item.trim())
				.filter(Boolean);
			if (items.length === 0) return "false";
			return `${text} IN (${items.map(myLiteral).join(", ")})`;
		}
		default:
			return `${col} ${operator} ${myLiteral(value)}`;
	}
};

export const getMysqlRows = async (
	target: MysqlTarget,
	query: EditorRowsQuery,
): Promise<EditorRowsResult> => {
	const from = myTable(query.schema, query.table);
	const where =
		query.filters.length > 0
			? `WHERE ${query.filters.map((f) => `(${filterSql(f)})`).join(query.match === "any" ? " OR " : " AND ")}`
			: "";
	const hex = new Set(query.hexColumns ?? []);
	const select =
		query.columns.length > 0
			? query.columns
					.map((c) => (hex.has(c) ? `HEX(${myIdent(c)})` : myIdent(c)))
					.join(", ")
			: "1";
	// MySQL sorts NULLs first ascending; match Postgres' NULLS LAST.
	const order =
		query.sort.length > 0
			? `ORDER BY ${query.sort
					.map((s) =>
						s.direction === "desc"
							? `${myIdent(s.column)} DESC`
							: `${myIdent(s.column)} IS NULL, ${myIdent(s.column)} ASC`,
					)
					.join(", ")}`
			: "";
	const [rows, count] = await queryMysql(target, [
		`SELECT ${select} FROM ${from} ${where} ${order} LIMIT ${query.limit} OFFSET ${query.offset}`,
		`SELECT COUNT(*) FROM (SELECT 1 FROM ${from} ${where} LIMIT ${COUNT_CAP}) c`,
	]);
	return {
		rows: query.columns.length > 0 ? (rows?.rows ?? []) : [],
		total: Number(count?.rows[0]?.[0] ?? 0),
		countCap: COUNT_CAP,
	};
};

const commandLabel = (sql: string, rows: number) => {
	const keyword = leadingKeyword(stripMysqlComments(sql));
	if (["INSERT", "UPDATE", "DELETE", "REPLACE"].includes(keyword)) {
		return `${keyword} ${Math.max(rows, 0)}`;
	}
	const words =
		/^\s*(\w+)(?:\s+(TABLE|VIEW|DATABASE|SCHEMA|INDEX|PROCEDURE|FUNCTION|TRIGGER|EVENT|USER))?/i.exec(
			stripMysqlComments(sql),
		);
	return (
		[words?.[1], words?.[2]].filter(Boolean).join(" ").toUpperCase() || "OK"
	);
};

/**
 * Runs user SQL statement by statement in one client session. Marker queries
 * between statements carry row counts and timings and show which output
 * belongs to which statement. With `continueOnError`, later statements still
 * run after a failure (used to always drop a helper procedure).
 */
export const runMysqlScript = async (
	target: MysqlTarget,
	sql: string,
	{
		transaction = false,
		maxRows = 1000,
		timeoutMs = 60_000,
		continueOnError = false,
	}: {
		transaction?: boolean;
		maxRows?: number;
		timeoutMs?: number;
		continueOnError?: boolean;
	} = {},
): Promise<EditorScriptResult> => {
	let statements: ReturnType<typeof splitMysqlSql>;
	try {
		statements = splitMysqlSql(sql);
	} catch (error) {
		if (error instanceof SqlSplitError)
			throw new MysqlEditorError(error.message);
		throw error;
	}
	if (statements.length === 0) {
		throw new MysqlEditorError("There's no SQL to run.");
	}

	const delimiter = delimiterToken();
	const token = `@@oh-${randomBytes(8).toString("hex")}`;
	const lines = prelude(delimiter);
	if (transaction) lines.push(`START TRANSACTION ${delimiter}`);
	statements.forEach((statement, index) => {
		lines.push(
			`SELECT '${token}:B:${index}' AS oh_marker, UNIX_TIMESTAMP(NOW(6)) AS oh_t ${delimiter}`,
		);
		lines.push(`${statement.sql}\n${delimiter}`);
		lines.push(
			`SELECT '${token}:E:${index}' AS oh_marker, ROW_COUNT() AS oh_rows, UNIX_TIMESTAMP(NOW(6)) AS oh_t ${delimiter}`,
		);
	});
	if (transaction) lines.push(`COMMIT ${delimiter}`);

	// Each pushed entry may span several lines, so number them as the client sees them.
	const script = lines.join("\n").split("\n");
	const lineOf: number[] = [];
	{
		let n = 1;
		for (const entry of lines) {
			lineOf.push(n);
			n += entry.split("\n").length;
		}
	}
	const ranges = statements.map((statement, index) => {
		const entry =
			prelude(delimiter).length + (transaction ? 1 : 0) + index * 3 + 1;
		const start = lineOf[entry] ?? 0;
		return {
			start,
			end: start + (statement.sql.match(/\n/g)?.length ?? 0) + 1,
		};
	});

	const result = await runClient(target, script, {
		force: continueOnError,
		timeoutMs,
	});
	const sets = parseMysqlXml(result.stdout);
	const errors = parseErrors(result.stderr);

	type Block = {
		sets: XmlResultSet[];
		started: number | null;
		ended: number | null;
		rows: number | null;
		ran: boolean;
		done: boolean;
	};
	const blocks: Block[] = statements.map(() => ({
		sets: [],
		started: null,
		ended: null,
		rows: null,
		ran: false,
		done: false,
	}));
	let current: number | null = null;
	for (const set of sets) {
		const marker = set.columns[0] === "oh_marker" ? set.rows[0] : undefined;
		const value = marker?.[0];
		if (marker && value?.startsWith(`${token}:`)) {
			const [, kind, index] = value.split(":");
			const block = blocks[Number(index)];
			if (!block) continue;
			if (kind === "B") {
				current = Number(index);
				block.ran = true;
				block.started = Number(marker[1]);
			} else {
				block.done = true;
				block.rows = Number(marker[1]);
				block.ended = Number(marker[2]);
				current = null;
			}
			continue;
		}
		if (current !== null) blocks[current]?.sets.push(set);
	}

	const errorFor = (index: number) => {
		const range = ranges[index];
		return errors.filter(
			(e) =>
				e.line !== null &&
				range &&
				e.line >= range.start &&
				e.line <= range.end,
		);
	};
	const attached = new Set<ClientError>();
	const failed = result.exitCode !== 0;

	const results: EditorStatementResult[] = statements.map(
		(statement, index) => {
			const block = blocks[index] as Block;
			const base = {
				sql: statement.sql,
				line: statement.line,
				command: null,
				columns: [] as string[],
				rows: [] as (string | null)[][],
				rowCount: 0,
				truncated: false,
				durationMs: null,
				error: null,
			};
			const own = errorFor(index);
			const unmatchedFailure =
				failed && block.ran && !block.done && own.length === 0;
			if (own.length > 0 || unmatchedFailure) {
				for (const e of own) attached.add(e);
				const fallback = errors.find((e) => !attached.has(e));
				if (unmatchedFailure && fallback) attached.add(fallback);
				return {
					...base,
					status: "error" as const,
					error:
						own.map((e) => e.message).join("\n") ||
						fallback?.message ||
						result.stderr.trim() ||
						"The statement failed.",
				};
			}
			if (!block.ran) return { ...base, status: "skipped" as const };
			const durationMs =
				block.started !== null && block.ended !== null
					? Math.max(0, (block.ended - block.started) * 1000)
					: null;
			const set = block.sets[block.sets.length - 1];
			if (set && set.columns.length > 0) {
				return {
					...base,
					status: "success" as const,
					columns: set.columns,
					rows: set.rows.slice(0, maxRows),
					rowCount: set.rows.length,
					truncated: set.rows.length > maxRows,
					durationMs,
				};
			}
			return {
				...base,
				status: "success" as const,
				command: set
					? "No rows returned"
					: commandLabel(statement.sql, block.rows ?? 0),
				rowCount: Math.max(block.rows ?? 0, 0),
				durationMs,
			};
		},
	);

	const leftover = errors.filter((e) => !attached.has(e)).map((e) => e.message);
	return {
		statements: results,
		messages: [notices(result.stderr), ...leftover].filter(Boolean).join("\n"),
		rolledBack: transaction && failed,
		outputTruncated: result.truncated,
	};
};
