import { MariaSQL, MySQL } from "@codemirror/lang-sql";
import { type Dialect, prettyWith, randomSuffix } from "./dialect";
import { describeKey } from "./dialect-postgres";
import type { ColumnDraft, RowKey, TableRef } from "./sql";

const ident = (name: string) => `\`${name.replaceAll("`", "``")}\``;

/** Every editor session turns NO_BACKSLASH_ESCAPES off, so backslashes escape. */
const literal = (value: string) =>
	`'${value.replaceAll("\\", "\\\\").replaceAll("'", "''").replaceAll("\0", "\\0")}'`;

const qualified = ({ schema, name }: TableRef) =>
	`${ident(schema)}.${ident(name)}`;

const RESERVED = new Set(
	"ADD ALL ALTER ANALYZE AND AS ASC BEFORE BETWEEN BIGINT BINARY BLOB BOTH BY CALL CASCADE CASE CHANGE CHAR CHARACTER CHECK COLLATE COLUMN CONDITION CONSTRAINT CONTINUE CONVERT CREATE CROSS CURRENT_DATE CURRENT_TIME CURRENT_TIMESTAMP CURRENT_USER CURSOR DATABASE DATABASES DEC DECIMAL DECLARE DEFAULT DELAYED DELETE DESC DESCRIBE DISTINCT DIV DOUBLE DROP DUAL EACH ELSE ELSEIF EXISTS EXIT EXPLAIN FALSE FETCH FLOAT FOR FORCE FOREIGN FROM FULLTEXT FUNCTION GRANT GROUP GROUPS HAVING IF IGNORE IN INDEX INNER INSERT INT INTEGER INTERVAL INTO IS JOIN KEY KEYS KILL LEADING LEFT LIKE LIMIT LINES LOAD LOCK LONG LOOP MATCH MOD NATURAL NOT NULL NUMERIC ON OPTION OR ORDER OUT OUTER PRIMARY PROCEDURE RANGE RANK READ REAL REFERENCES REGEXP RENAME REPEAT REPLACE REQUIRE RESTRICT RETURN REVOKE RIGHT RLIKE ROW ROWS SCHEMA SELECT SET SHOW SIGNAL SPATIAL SQL TABLE THEN TO TRAILING TRIGGER TRUE UNION UNIQUE UNLOCK UNSIGNED UPDATE USAGE USE USING VALUES VARCHAR WHEN WHERE WHILE WINDOW WITH WRITE XOR".split(
		" ",
	),
);

const prettyIdent = prettyWith(RESERVED, ident);

const prettyQualified = ({ schema, name }: TableRef) =>
	`${prettyIdent(schema)}.${prettyIdent(name)}`;

const keyPredicate = (key: RowKey) =>
	Object.entries(key)
		.map(([column, value]) =>
			value === null
				? `${ident(column)} IS NULL`
				: `${ident(column)} = ${literal(value)}`,
		)
		.join(" AND ");

const valueSql = (value: string | null) =>
	value === null ? "NULL" : literal(value);

const columnDefinition = (c: ColumnDraft & { comment?: string }) => {
	const parts = [prettyIdent(c.name.trim()), c.type.trim() || "text"];
	if (!c.nullable && !c.primaryKey) parts.push("NOT NULL");
	if (c.default.trim()) parts.push(`DEFAULT ${c.default.trim()}`);
	if (c.unique && !c.primaryKey) parts.push("UNIQUE");
	if (c.comment?.trim()) parts.push(`COMMENT ${literal(c.comment.trim())}`);
	return parts.join(" ");
};

const truncate = (text: string, max: number) =>
	text.length > max ? `${text.slice(0, max - 1)}…` : text;

const mysqlFlavor = (engine: "mysql" | "mariadb"): Dialect => ({
	engine,
	label: engine === "mysql" ? "MySQL" : "MariaDB",
	codemirror: engine === "mysql" ? MySQL : MariaSQL,
	schemasAreDatabases: true,
	schemaNoun: "database",
	defaultSchema: (catalog) =>
		catalog?.database || (catalog?.schemas[0]?.name ?? ""),

	ident,
	literal,
	prettyIdent,
	prettyQualified,
	asText: (expr) => `CAST(${expr} AS CHAR)`,
	ilike: "LIKE",

	commonTypes: [
		"bigint",
		"int",
		"smallint",
		"tinyint(1)",
		"decimal(10,2)",
		"double",
		"float",
		"varchar(255)",
		"char(1)",
		"text",
		"longtext",
		"boolean",
		"json",
		"datetime",
		"timestamp",
		"date",
		"time",
		"year",
		"enum('a','b')",
		"blob",
		"varbinary(255)",
		"bigint unsigned AUTO_INCREMENT",
	],
	starterColumns: () => [
		{
			name: "id",
			type: "bigint unsigned AUTO_INCREMENT",
			nullable: false,
			default: "",
			primaryKey: true,
			unique: false,
		},
		{
			name: "name",
			type: "varchar(255)",
			nullable: true,
			default: "",
			primaryKey: false,
			unique: false,
		},
		{
			name: "created_at",
			type: "datetime",
			nullable: false,
			default: "CURRENT_TIMESTAMP",
			primaryKey: false,
			unique: false,
		},
	],
	numericType: /int|decimal|numeric|float|double|real|year/,
	isBinaryType: (type) =>
		/^(binary|varbinary|tinyblob|blob|mediumblob|longblob|bit|geometry|point|linestring|polygon|multipoint|multilinestring|multipolygon|geometrycollection)\b/i.test(
			type,
		),
	canEditWithoutPrimaryKey: false,
	hasMaterializedViews: false,
	supportsCascade: false,
	supportsViewComments: false,
	indexMethods: ["BTREE", "HASH", "FULLTEXT", "SPATIAL"],
	supportsConcurrentIndex: false,
	supportsPartialIndex: false,
	referentialActions: ["NO ACTION", "RESTRICT", "CASCADE", "SET NULL"],

	// MySQL has no anonymous code blocks, so a short-lived procedure checks
	// that each row still exists (locking it) and applies everything in one
	// transaction. The run continues past a failed CALL so the procedure is
	// always dropped.
	changes: (table, changes) => {
		const target = qualified(table);
		const suffix = randomSuffix();
		const counter = `oh_rows_${suffix}`;
		const lines: string[] = [];
		const check = (key: RowKey, verb: string) => {
			lines.push(
				`  SELECT COUNT(*) INTO ${counter} FROM ${target} WHERE ${keyPredicate(key)} FOR UPDATE;`,
			);
			lines.push(
				`  IF ${counter} <> 1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = ${literal(
					truncate(
						`Couldn't ${verb} the row where ${truncate(describeKey(key), 40)}: it changed or was deleted. Reload and try again.`,
						128,
					),
				)}; END IF;`,
			);
		};
		for (const change of changes) {
			if (change.kind === "update") {
				const sets = Object.entries(change.values)
					.map(([column, value]) => `${ident(column)} = ${valueSql(value)}`)
					.join(", ");
				if (!sets) continue;
				check(change.key, "update");
				lines.push(
					`  UPDATE ${target} SET ${sets} WHERE ${keyPredicate(change.key)};`,
				);
			} else if (change.kind === "delete") {
				check(change.key, "delete");
				lines.push(
					`  DELETE FROM ${target} WHERE ${keyPredicate(change.key)};`,
				);
			} else {
				const entries = Object.entries(change.values);
				lines.push(
					`  INSERT INTO ${target} (${entries.map(([c]) => ident(c)).join(", ")}) VALUES (${entries.map(([, v]) => valueSql(v)).join(", ")});`,
				);
			}
		}
		if (lines.length === 0) return { sql: "", continueOnError: false };
		const procedure = `${ident(table.schema)}.${ident(`oh_save_${suffix}`)}`;
		return {
			continueOnError: true,
			sql: [
				"DELIMITER $$",
				`CREATE PROCEDURE ${procedure}()`,
				"BEGIN",
				`  DECLARE ${counter} INT DEFAULT 0;`,
				"  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;",
				"  START TRANSACTION;",
				...lines,
				"  COMMIT;",
				"END $$",
				"DELIMITER ;",
				`CALL ${procedure}();`,
				`DROP PROCEDURE ${procedure};`,
			].join("\n"),
		};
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
		`ALTER TABLE ${prettyQualified(table)} ADD COLUMN ${columnDefinition({ ...column, primaryKey: false })};`,
	// CHANGE COLUMN restates the whole definition, so unchanged parts
	// (auto-increment, generation, comment) are carried over.
	alterColumn: (table, before, after) => {
		const name = after.name.trim() || before.name;
		const type = after.type.trim() || before.type;
		const nextDefault = after.default.trim();
		const changed =
			name !== before.name ||
			type !== before.type ||
			after.nullable !== before.nullable ||
			nextDefault !== (before.default ?? "") ||
			after.comment.trim() !== (before.comment ?? "");
		if (!changed) return "";
		const parts = [
			`ALTER TABLE ${prettyQualified(table)} CHANGE COLUMN ${prettyIdent(before.name)} ${prettyIdent(name)} ${type}`,
		];
		if (before.generated) {
			parts.push(
				`GENERATED ALWAYS AS (${before.default ?? ""}) ${before.generated === "s" ? "STORED" : "VIRTUAL"}`,
			);
		}
		parts.push(after.nullable ? "NULL" : "NOT NULL");
		if (!before.generated && nextDefault) parts.push(`DEFAULT ${nextDefault}`);
		if (before.identity && !/auto_increment/i.test(type)) {
			parts.push("AUTO_INCREMENT");
		}
		if (after.comment.trim()) {
			parts.push(`COMMENT ${literal(after.comment.trim())}`);
		}
		return `${parts.join(" ")};`;
	},
	dropColumn: (table, column) =>
		`ALTER TABLE ${prettyQualified(table)} DROP COLUMN ${prettyIdent(column)};`,
	dropConstraint: (table, constraint) => {
		const t = `ALTER TABLE ${prettyQualified(table)}`;
		const name = prettyIdent(constraint.name);
		switch (constraint.type) {
			case "p":
				return `${t} DROP PRIMARY KEY;`;
			case "f":
				return `${t} DROP FOREIGN KEY ${name};`;
			case "u":
				return `${t} DROP INDEX ${name};`;
			default:
				return engine === "mysql"
					? `${t} DROP CHECK ${name};`
					: `${t} DROP CONSTRAINT ${name};`;
		}
	},
	createIndex: (index) => {
		const name =
			index.name.trim() ||
			`idx_${index.table.name}_${index.columns.join("_")}`
				.replace(/[^A-Za-z0-9_]/g, "_")
				.slice(0, 64);
		const special = index.method === "FULLTEXT" || index.method === "SPATIAL";
		const kind = special ? `${index.method} ` : index.unique ? "UNIQUE " : "";
		return `CREATE ${kind}INDEX ${prettyIdent(name)} ON ${prettyQualified(index.table)} (${index.columns.map(prettyIdent).join(", ")})${special ? "" : ` USING ${index.method}`};`;
	},
	dropIndex: (index) =>
		index.primary
			? `ALTER TABLE ${prettyQualified({ schema: index.schema, name: index.table })} DROP PRIMARY KEY;`
			: `DROP INDEX ${prettyIdent(index.name)} ON ${prettyQualified({ schema: index.schema, name: index.table })};`,

	createSchema: (name) => `CREATE DATABASE ${prettyIdent(name)};`,
	dropSchema: (name) => `DROP DATABASE ${prettyIdent(name)};`,
	renameRelation: (table, _kind, name) =>
		`RENAME TABLE ${prettyQualified(table)} TO ${prettyQualified({ schema: table.schema, name })};`,
	truncate: (table) => `TRUNCATE TABLE ${prettyQualified(table)};`,
	dropRelation: (table, kind) =>
		`DROP ${kind === "v" ? "VIEW" : "TABLE"} ${prettyQualified(table)};`,
	commentRelation: (table, _kind, comment) =>
		`ALTER TABLE ${prettyQualified(table)} COMMENT = ${literal(comment.trim())};`,
	replaceView: (table, _kind, definition) =>
		`CREATE OR REPLACE VIEW ${prettyQualified(table)} AS\n${definition.trim().replace(/;?$/, ";")}`,
});

export const mysqlDialect = mysqlFlavor("mysql");
export const mariadbDialect = mysqlFlavor("mariadb");
