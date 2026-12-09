import type { Dialect } from "./dialect";
import type { TableRef } from "./sql";

export type JoinType = "INNER" | "LEFT" | "RIGHT" | "FULL";
export type Aggregate =
	| ""
	| "COUNT"
	| "COUNT DISTINCT"
	| "SUM"
	| "AVG"
	| "MIN"
	| "MAX";
export type QueryOperator =
	| "="
	| "<>"
	| "<"
	| "<="
	| ">"
	| ">="
	| "contains"
	| "starts with"
	| "LIKE"
	| "ILIKE"
	| "IN"
	| "NOT IN"
	| "IS NULL"
	| "IS NOT NULL";

/** A column reference: the source's alias and the column name. */
export type ColumnRef = { source: string; column: string };

export type QuerySource = TableRef & { alias: string };

export type QueryJoin = QuerySource & {
	type: JoinType;
	on: { left: ColumnRef | null; right: ColumnRef | null };
};

export type QueryColumn = {
	/** `null` column with an aggregate means COUNT(*). */
	ref: ColumnRef | null;
	aggregate: Aggregate;
	alias: string;
};

export type QueryFilter = {
	ref: ColumnRef | null;
	operator: QueryOperator;
	value: string;
};

export type QuerySort = { ref: ColumnRef | null; direction: "ASC" | "DESC" };

export type QueryModel = {
	base: QuerySource | null;
	joins: QueryJoin[];
	columns: QueryColumn[];
	distinct: boolean;
	filters: QueryFilter[];
	match: "AND" | "OR";
	sort: QuerySort[];
	limit: string;
};

export const emptyQuery = (): QueryModel => ({
	base: null,
	joins: [],
	columns: [],
	distinct: false,
	filters: [],
	match: "AND",
	sort: [],
	limit: "100",
});

export const NO_VALUE_OPERATORS: QueryOperator[] = ["IS NULL", "IS NOT NULL"];

const likeEscape = (value: string) => value.replace(/[\\%_]/g, "\\$&");

/** The SELECT a model describes, or an empty string until a table is chosen. */
export const buildQuerySql = (model: QueryModel, dialect: Dialect) => {
	if (!model.base) return "";
	const { prettyIdent, prettyQualified, literal } = dialect;

	const refSql = (ref: ColumnRef) =>
		`${prettyIdent(ref.source)}.${prettyIdent(ref.column)}`;

	const sourceSql = (source: QuerySource) =>
		source.alias === source.name
			? prettyQualified(source)
			: `${prettyQualified(source)} AS ${prettyIdent(source.alias)}`;

	const columnSql = (column: QueryColumn) => {
		let expr: string;
		if (!column.ref) {
			expr = column.aggregate ? "COUNT(*)" : "*";
		} else if (column.aggregate === "COUNT DISTINCT") {
			expr = `COUNT(DISTINCT ${refSql(column.ref)})`;
		} else if (column.aggregate) {
			expr = `${column.aggregate}(${refSql(column.ref)})`;
		} else {
			expr = refSql(column.ref);
		}
		return column.alias.trim()
			? `${expr} AS ${prettyIdent(column.alias.trim())}`
			: expr;
	};

	const list = (value: string) =>
		value
			.split(",")
			.map((v) => v.trim())
			.filter(Boolean)
			.map(literal)
			.join(", ");

	const filterSql = (filter: QueryFilter) => {
		if (!filter.ref) return null;
		const col = refSql(filter.ref);
		switch (filter.operator) {
			case "IS NULL":
			case "IS NOT NULL":
				return `${col} ${filter.operator}`;
			case "IN":
			case "NOT IN":
				return `${col} ${filter.operator} (${list(filter.value) || "NULL"})`;
			case "contains":
				return `${dialect.asText(col)} ${dialect.ilike} ${literal(`%${likeEscape(filter.value)}%`)}`;
			case "starts with":
				return `${dialect.asText(col)} ${dialect.ilike} ${literal(`${likeEscape(filter.value)}%`)}`;
			default:
				return `${col} ${filter.operator} ${literal(filter.value)}`;
		}
	};

	const columns = model.columns.filter((c) => c.ref || c.aggregate);
	const select =
		columns.length > 0 ? columns.map(columnSql).join(",\n       ") : "*";
	const lines = [`SELECT ${model.distinct ? "DISTINCT " : ""}${select}`];
	lines.push(`FROM ${sourceSql(model.base)}`);
	for (const join of model.joins) {
		const on =
			join.on.left && join.on.right
				? `${refSql(join.on.left)} = ${refSql(join.on.right)}`
				: "true";
		lines.push(`${join.type} JOIN ${sourceSql(join)} ON ${on}`);
	}
	const where = model.filters.map(filterSql).filter(Boolean);
	if (where.length > 0) {
		lines.push(`WHERE ${where.join(`\n  ${model.match} `)}`);
	}
	const aggregated = columns.some((c) => c.aggregate);
	const grouped = columns.filter((c) => !c.aggregate && c.ref);
	if (aggregated && grouped.length > 0) {
		lines.push(
			`GROUP BY ${grouped.map((c) => refSql(c.ref as ColumnRef)).join(", ")}`,
		);
	}
	const sort = model.sort.filter((s) => s.ref);
	if (sort.length > 0) {
		lines.push(
			`ORDER BY ${sort
				.map(
					(s) =>
						`${refSql(s.ref as ColumnRef)}${s.direction === "DESC" ? " DESC" : ""}`,
				)
				.join(", ")}`,
		);
	}
	const limit = Number.parseInt(model.limit, 10);
	if (Number.isFinite(limit) && limit > 0) lines.push(`LIMIT ${limit}`);
	return `${lines.join("\n")};`;
};

/** An alias for a table that isn't used by another source in the query yet. */
export const uniqueAlias = (name: string, taken: string[]) => {
	if (!taken.includes(name)) return name;
	let n = 2;
	while (taken.includes(`${name}_${n}`)) n++;
	return `${name}_${n}`;
};
