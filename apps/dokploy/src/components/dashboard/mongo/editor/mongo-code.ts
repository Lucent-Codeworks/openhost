import type { RouterOutputs } from "~/utils/api";

export type MongoCatalog = RouterOutputs["mongoEditor"]["catalog"];
export type MongoCollection = MongoCatalog["collections"][number];
export type MongoIndex = MongoCollection["indexes"][number];
export type DocumentsResult = RouterOutputs["mongoEditor"]["documents"];
export type MongoCell = NonNullable<DocumentsResult["rows"][number][number]>;
export type MongoCellType = MongoCell["t"];
export type MongoScriptResult = RouterOutputs["mongoEditor"]["run"];

export type CollectionRef = { database: string; name: string };

export type MongoChange =
	| { kind: "insert"; set: Record<string, MongoCell> }
	| { kind: "delete"; id: string; label: string }
	| {
			kind: "update";
			id: string;
			label: string;
			set: Record<string, MongoCell>;
			unset: string[];
			expect: Record<string, MongoCell | null>;
	  };

export const collectionKey = ({ database, name }: CollectionRef) =>
	`${database}.${name}`;

export const TYPE_LABEL: Record<MongoCellType, string> = {
	string: "string",
	int: "int32",
	long: "int64",
	double: "double",
	decimal: "decimal128",
	bool: "bool",
	date: "date",
	objectId: "ObjectId",
	null: "null",
	object: "object",
	array: "array",
	other: "BSON",
};

/** Types a user can pick for a value, in the order they're offered. */
export const EDITABLE_TYPES: MongoCellType[] = [
	"string",
	"int",
	"long",
	"double",
	"decimal",
	"bool",
	"date",
	"objectId",
	"object",
	"array",
	"null",
];

export const isCompound = (t: MongoCellType) =>
	t === "object" || t === "array" || t === "other";

const js = (text: string) => JSON.stringify(text);
const IDENT = /^[A-Za-z_$][\w$]*$/;
const key = (name: string) => (IDENT.test(name) ? name : js(name));

/** Shell code for a collection, relative to the database `db` starts on. */
export const collectionExpr = (ref: CollectionRef, current?: string) =>
	`${ref.database === current ? "db" : `db.getSiblingDB(${js(ref.database)})`}.getCollection(${js(ref.name)})`;

const doubleLiteral = (value: string) =>
	/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(value) && /[.e]/i.test(value)
		? value
		: `Double(${/^-?\d+$/.test(value) ? value : js(value)})`;

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** Shell syntax for canonical Extended JSON, so scripts keep exact BSON types. */
const fromEjson = (value: Json, indent: string): string => {
	if (value === null || typeof value !== "object") return JSON.stringify(value);
	const inner = `${indent}  `;
	if (Array.isArray(value)) {
		const items = value.map((v) => fromEjson(v, inner));
		const flat = `[${items.join(", ")}]`;
		return flat.length <= 72 && !flat.includes("\n")
			? flat
			: `[\n${items.map((i) => `${inner}${i}`).join(",\n")}\n${indent}]`;
	}
	const keys = Object.keys(value);
	const only = keys.length === 1 ? keys[0] : undefined;
	const v = only ? value[only] : undefined;
	switch (only) {
		case "$oid":
			return `ObjectId(${js(String(v))})`;
		case "$numberInt":
			return String(v);
		case "$numberLong":
			return `NumberLong(${js(String(v))})`;
		case "$numberDecimal":
			return `NumberDecimal(${js(String(v))})`;
		case "$numberDouble":
			return doubleLiteral(String(v));
		case "$date": {
			const ms =
				v && typeof v === "object" && !Array.isArray(v)
					? Number(v.$numberLong)
					: typeof v === "string"
						? Date.parse(v)
						: Number(v);
			return Number.isFinite(ms)
				? `ISODate(${js(new Date(ms).toISOString())})`
				: `EJSON.parse(${js(JSON.stringify(value))})`;
		}
		case "$regularExpression":
			if (v && typeof v === "object" && !Array.isArray(v)) {
				return `RegExp(${js(String(v.pattern))}, ${js(String(v.options ?? ""))})`;
			}
			break;
	}
	if (
		only?.startsWith("$") ||
		keys.some((k) => k.startsWith("$") && k !== only)
	) {
		return `EJSON.parse(${js(JSON.stringify(value))})`;
	}
	const entries = keys.map(
		(k) => `${key(k)}: ${fromEjson(value[k] as Json, inner)}`,
	);
	if (entries.length === 0) return "{}";
	const flat = `{ ${entries.join(", ")} }`;
	return flat.length <= 72 && !flat.includes("\n")
		? flat
		: `{\n${entries.map((e) => `${inner}${e}`).join(",\n")}\n${indent}}`;
};

/**
 * A cell as shell code. Edited object and array cells have no canonical form
 * yet, so their text is used as typed.
 */
export const cellLiteral = (cell: MongoCell, indent = ""): string => {
	const v = cell.v ?? "";
	switch (cell.t) {
		case "string":
			return js(v);
		case "int":
		case "bool":
			return v;
		case "long":
			return `NumberLong(${js(v)})`;
		case "double":
			return doubleLiteral(v);
		case "decimal":
			return `NumberDecimal(${js(v)})`;
		case "date":
			return `ISODate(${js(v)})`;
		case "objectId":
			return `ObjectId(${js(v)})`;
		case "null":
			return "null";
	}
	if (cell.c !== undefined) {
		try {
			return fromEjson(JSON.parse(cell.c) as Json, indent);
		} catch {}
	}
	return v;
};

/** Canonical Extended JSON for a cell, used to find a document by its _id. */
export const cellToEjson = (cell: MongoCell): string => {
	const v = cell.v ?? "";
	switch (cell.t) {
		case "string":
			return js(v);
		case "int":
			return JSON.stringify({ $numberInt: v });
		case "long":
			return JSON.stringify({ $numberLong: v });
		case "double":
			return JSON.stringify({ $numberDouble: v });
		case "decimal":
			return JSON.stringify({ $numberDecimal: v });
		case "bool":
			return v;
		case "date":
			return JSON.stringify({ $date: { $numberLong: String(Date.parse(v)) } });
		case "objectId":
			return JSON.stringify({ $oid: v });
		case "null":
			return "null";
	}
	return cell.c ?? v;
};

/** A whole document as editable shell code. */
export const documentLiteral = (
	columns: { name: string }[],
	row: (MongoCell | null)[],
) => {
	const entries = columns.flatMap((column, i) => {
		const cell = row[i];
		return cell ? [`  ${key(column.name)}: ${cellLiteral(cell, "  ")}`] : [];
	});
	return entries.length ? `{\n${entries.join(",\n")}\n}` : "{}";
};

const fields = (cells: Record<string, MongoCell>) => {
	const entries = Object.entries(cells).map(
		([k, cell]) => `${key(k)}: ${cellLiteral(cell, "  ")}`,
	);
	return entries.length ? `{ ${entries.join(", ")} }` : "{}";
};

const idLiteral = (id: string) => {
	try {
		return fromEjson(JSON.parse(id) as Json, "");
	} catch {
		return id;
	}
};

/** Roughly what a save does, as shell code, for the preview. */
export const changesToShell = (
	ref: CollectionRef,
	changes: MongoChange[],
	current?: string,
) => {
	const coll = collectionExpr(ref, current);
	return changes
		.map((change) => {
			if (change.kind === "insert") {
				return `${coll}.insertOne(${fields(change.set)});`;
			}
			if (change.kind === "delete") {
				return `${coll}.deleteOne({ _id: ${idLiteral(change.id)} });`;
			}
			const filter = [
				`_id: ${idLiteral(change.id)}`,
				...Object.entries(change.expect).map(
					([k, cell]) =>
						`${key(k)}: ${cell ? cellLiteral(cell) : "{ $exists: false }"}`,
				),
			];
			const update = [
				...(Object.keys(change.set).length
					? [`$set: ${fields(change.set)}`]
					: []),
				...(change.unset.length
					? [
							`$unset: { ${change.unset.map((k) => `${key(k)}: ""`).join(", ")} }`,
						]
					: []),
			];
			return `${coll}.updateOne({ ${filter.join(", ")} }, { ${update.join(", ")} });`;
		})
		.join("\n");
};

/** Whether text could become a value of this type; the server checks it again. */
export const valueProblem = (t: MongoCellType, v: string): string | null => {
	switch (t) {
		case "int": {
			const n = Number(v);
			return /^-?\d+$/.test(v) && n >= -2147483648 && n <= 2147483647
				? null
				: "a 32-bit whole number";
		}
		case "long":
			return /^-?\d+$/.test(v) ? null : "a whole number";
		case "double":
			return v.trim() && !Number.isNaN(Number(v)) ? null : "a number";
		case "decimal":
			return /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(v.trim())
				? null
				: "a decimal number";
		case "bool":
			return v === "true" || v === "false" ? null : "true or false";
		case "date":
			return Number.isNaN(Date.parse(v))
				? "a date, e.g. 2024-01-31T12:00:00Z"
				: null;
		case "objectId":
			return /^[0-9a-f]{24}$/i.test(v) ? null : "24 hex characters";
	}
	return null;
};
