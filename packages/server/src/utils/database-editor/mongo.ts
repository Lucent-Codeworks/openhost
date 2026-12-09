import { parse } from "@babel/parser";
import { getServiceContainer } from "../docker/utils";
import { execInContainer } from "./container-exec";
import { MongoLiteralError, shellLiteralToEjson } from "./mongo-literal";
import { COUNT_CAP, DatabaseEditorError } from "./types";

export class MongoEditorError extends DatabaseEditorError {}

export type MongoTarget = {
	appName: string;
	serverId?: string | null;
	user: string;
	password: string;
	/** The database `db` points at when a script starts. */
	database: string;
};

export type MongoCellType =
	| "string"
	| "int"
	| "long"
	| "double"
	| "decimal"
	| "bool"
	| "date"
	| "objectId"
	| "null"
	| "object"
	| "array"
	| "other";

/**
 * One field value. `v` is what the grid shows and edits; `c` is the exact
 * canonical Extended JSON for values whose `v` loses detail (objects, arrays,
 * binary and other BSON types).
 */
export type MongoCell = { t: MongoCellType; v: string | null; c?: string };

export type MongoTable = {
	columns: { name: string; type: MongoCellType }[];
	/** `null` where a document doesn't have the field. */
	rows: (MongoCell | null)[][];
};

export type MongoIndex = {
	name: string;
	key: string;
	fields: { field: string; direction: string }[];
	unique: boolean;
	sparse: boolean;
	hidden: boolean;
	expireAfterSeconds: number | null;
	partialFilter: string | null;
	size: number;
};

export type MongoCollection = {
	database: string;
	name: string;
	type: "collection" | "view" | "timeseries";
	count: number;
	size: number;
	storageSize: number;
	avgObjSize: number;
	indexSize: number;
	capped: boolean;
	validator: string | null;
	validationLevel: string | null;
	validationAction: string | null;
	viewOn: string | null;
	pipeline: string | null;
	indexes: MongoIndex[];
};

export type MongoCatalog = {
	version: string;
	user: string;
	replicaSet: boolean;
	databases: { name: string; size: number; empty: boolean }[];
	collections: MongoCollection[];
};

export type MongoDocumentsQuery = {
	database: string;
	collection: string;
	/** Shell-style filter text, e.g. `{ status: "active" }`. */
	filter: string;
	sort: { field: string; direction: "asc" | "desc" }[];
	limit: number;
	offset: number;
};

export type MongoDocumentsResult = MongoTable & {
	total: number;
	countCap: number;
};

export type MongoFieldStats = {
	path: string;
	/** Documents in the sample that have the field. */
	count: number;
	types: Partial<Record<MongoCellType, number>>;
};

export type MongoChange =
	| { kind: "insert"; set: Record<string, MongoCell> }
	| { kind: "delete"; id: string; label: string }
	| {
			kind: "update";
			id: string;
			label: string;
			set: Record<string, MongoCell>;
			unset: string[];
			/** Values the fields had when loaded; `null` means the field was missing. */
			expect: Record<string, MongoCell | null>;
	  }
	| { kind: "replace"; id: string; label: string; document: string };

export type MongoScriptValue =
	| { kind: "none" }
	| ({ kind: "documents"; truncated: boolean } & MongoTable)
	| { kind: "value"; text: string };

export type MongoScriptResult = {
	status: "success" | "error";
	error: string | null;
	/** What the script printed, one entry per print() call. */
	output: string[];
	result: MongoScriptValue;
	durationMs: number | null;
	/** Shell warnings that aren't part of the script's output. */
	notices: string;
};

const LOG_MARK = "\u0001OH";

// Runs first in every mongosh process. Reads the connection details from
// stdin so the password never appears in a process list, sends print()
// output to stderr so stdout holds only the --json result, and defines the
// helpers later --eval steps use to turn BSON into grid cells and back.
const PRELUDE = `
const __in = JSON.parse(require("fs").readFileSync(0, "utf8"));
db = connect("mongodb://" + encodeURIComponent(__in.user) + ":" + encodeURIComponent(__in.password) + "@127.0.0.1:27017/" + encodeURIComponent(__in.database) + "?authSource=admin&directConnection=true&appName=openhost-editor");
delete __in.password;
globalThis.__ohResult = undefined;
globalThis.__oh = (() => {
	const fmt = (a) => {
		if (typeof a === "string") return a;
		try { return EJSON.stringify(a, undefined, 2, { relaxed: true }); }
		catch (e) { return require("util").inspect(a, { depth: 6 }); }
	};
	const out = (...args) => { process.stderr.write("${LOG_MARK}" + JSON.stringify(args.map(fmt).join(" ")) + "\\n"); };
	print = out; printjson = out;
	console.log = out; console.info = out; console.warn = out; console.error = out;

	const cell = (v) => {
		if (v === null || v === undefined) return { t: "null", v: null };
		if (typeof v === "string") return { t: "string", v };
		if (typeof v === "boolean") return { t: "bool", v: String(v) };
		if (typeof v === "number") return { t: Number.isInteger(v) && Math.abs(v) < 2147483648 ? "int" : "double", v: String(v) };
		if (v instanceof Date) return { t: "date", v: isNaN(v.getTime()) ? "Invalid Date" : v.toISOString() };
		switch (v._bsontype) {
			case "ObjectId": case "ObjectID": return { t: "objectId", v: v.toHexString() };
			case "Int32": return { t: "int", v: String(v.value) };
			case "Double": return { t: "double", v: String(v.value) };
			case "Long": return { t: "long", v: v.toString() };
			case "Decimal128": return { t: "decimal", v: v.toString() };
		}
		const t = Array.isArray(v) ? "array" : v._bsontype ? "other" : "object";
		return { t, v: EJSON.stringify(v, { relaxed: true }), c: EJSON.stringify(v, { relaxed: false }) };
	};

	const value = (field, c) => {
		const bad = (what) => { throw new Error("\\"" + field + "\\" isn't a valid " + what + ": " + c.v); };
		const v = c.v === null ? "" : String(c.v);
		switch (c.t) {
			case "null": return null;
			case "string": return v;
			case "bool": return v === "true" ? true : v === "false" ? false : bad("boolean (true or false)");
			case "int": {
				const n = Number(v);
				if (!/^-?\\d+$/.test(v) || n < -2147483648 || n > 2147483647) bad("32-bit integer");
				return new Int32(n);
			}
			case "long":
				if (!/^-?\\d+$/.test(v)) bad("integer");
				return Long.fromString(v);
			case "double": {
				const n = Number(v);
				if (!v.trim() || (isNaN(n) && v !== "NaN")) bad("number");
				return new Double(n);
			}
			case "decimal":
				try { return Decimal128.fromString(v); } catch (e) { return bad("decimal"); }
			case "date": {
				const d = new Date(v);
				if (isNaN(d.getTime())) bad("date");
				return d;
			}
			case "objectId":
				if (!/^[0-9a-f]{24}$/i.test(v)) bad("ObjectId (24 hex characters)");
				return new ObjectId(v);
		}
		const parsed = EJSON.parse(c.c, { relaxed: false });
		if (c.t === "array" && !Array.isArray(parsed)) bad("array");
		if (c.t === "object" && (parsed === null || typeof parsed !== "object" || Array.isArray(parsed) || parsed._bsontype)) bad("object");
		return parsed;
	};

	const doc = (cells) => {
		const d = {};
		for (const k of Object.keys(cells)) d[k] = value(k, cells[k]);
		return d;
	};

	const isDocument = (x) => x !== null && typeof x === "object" && !Array.isArray(x) && !x._bsontype && !(x instanceof Date);

	const table = (docs) => {
		const names = [];
		const index = new Map();
		const counts = [];
		const rows = docs.map((d) => {
			const source = isDocument(d) ? d : { value: d };
			const row = [];
			for (const key of Object.keys(source)) {
				let i = index.get(key);
				if (i === undefined) {
					i = names.length;
					index.set(key, i);
					names.push(key);
					counts.push({});
				}
				const c = cell(source[key]);
				row[i] = c;
				counts[i][c.t] = (counts[i][c.t] || 0) + 1;
			}
			return row;
		});
		const dominant = (seen) => {
			const entries = Object.entries(seen).filter(([t]) => t !== "null");
			if (entries.length === 0) return "null";
			return entries.sort((a, b) => b[1] - a[1])[0][0];
		};
		return {
			columns: names.map((name, i) => ({ name, type: dominant(counts[i]) })),
			rows: rows.map((r) => names.map((_, i) => r[i] || null)),
		};
	};

	return { cell, value, doc, table, isDocument, start: Date.now() };
})();
`;

const runMongosh = async (
	target: MongoTarget,
	evals: string[],
	input: Record<string, unknown>,
	{ timeoutMs = 60_000 }: { timeoutMs?: number } = {},
) => {
	const container = await getServiceContainer(target.appName, target.serverId);
	if (!container) {
		throw new MongoEditorError(
			"The database isn't running. Start or deploy it to use the editor.",
		);
	}
	const started = Date.now();
	const result = await execInContainer({
		serverId: target.serverId,
		containerId: container.Id,
		args: [
			"mongosh",
			"--nodb",
			"--quiet",
			"--norc",
			"--json=relaxed",
			"--eval",
			PRELUDE,
			...evals.flatMap((code) => ["--eval", code]),
		],
		input: JSON.stringify({
			user: target.user,
			password: target.password,
			database: target.database,
			...input,
		}),
		timeoutMs: timeoutMs + 15_000,
	});
	const elapsed = Date.now() - started;

	if (
		result.exitCode !== 0 &&
		/executable file not found|mongosh: not found|no such file/i.test(
			result.stderr,
		)
	) {
		throw new MongoEditorError(
			"This MongoDB image has no mongosh shell. The editor needs MongoDB 6 or newer.",
		);
	}

	const output: string[] = [];
	const notices: string[] = [];
	for (const line of result.stderr.split("\n")) {
		if (line.startsWith(LOG_MARK)) {
			try {
				output.push(JSON.parse(line.slice(LOG_MARK.length)) as string);
			} catch {
				output.push(line.slice(LOG_MARK.length));
			}
		} else if (line.trim()) {
			notices.push(line);
		}
	}

	let value: unknown;
	let parsed = false;
	try {
		value = JSON.parse(result.stdout);
		parsed = true;
	} catch {
		value = undefined;
	}

	let error: string | null = null;
	if (result.truncated) {
		error = "The result was too large to show. Return fewer documents.";
	} else if (result.exitCode !== 0) {
		const message =
			parsed && value && typeof value === "object" && "message" in value
				? String((value as { message: unknown }).message)
				: result.stdout.trim() || notices.join("\n") || "mongosh failed";
		error = cleanMongoError(message);
	} else if (!parsed) {
		error = result.stdout.trim() || "mongosh returned no result";
	}

	return { value, error, output, notices: notices.join("\n"), elapsed };
};

const cleanMongoError = (message: string) =>
	message
		.replace(/^MongoServerError(\[\w+\])?: /, "")
		.replace(/^\w*Error: /, "")
		.trim();

const query = async <T>(
	target: MongoTarget,
	code: string,
	input: Record<string, unknown> = {},
	timeoutMs?: number,
): Promise<T> => {
	const result = await runMongosh(target, [code], input, { timeoutMs });
	if (result.error) throw new MongoEditorError(result.error);
	return result.value as T;
};

const toEjson = (text: string, what: string) => {
	try {
		return shellLiteralToEjson(text);
	} catch (error) {
		if (error instanceof MongoLiteralError) {
			throw new MongoEditorError(`Invalid ${what}: ${error.message}`);
		}
		throw error;
	}
};

export const getMongoCatalog = (target: MongoTarget) =>
	query<MongoCatalog>(
		target,
		`
const SYSTEM = ["admin", "config", "local"];
const dbs = db.adminCommand({ listDatabases: 1 }).databases
	.filter((d) => !SYSTEM.includes(d.name))
	.map((d) => ({ name: d.name, size: Number(d.sizeOnDisk || 0), empty: !!d.empty }));
if (!dbs.some((d) => d.name === __in.database)) dbs.push({ name: __in.database, size: 0, empty: true });
dbs.sort((a, b) => a.name.localeCompare(b.name));
const json = (v) => (v === undefined || v === null ? null : EJSON.stringify(v, { relaxed: true }));
const collections = [];
for (const d of dbs) {
	const sdb = db.getSiblingDB(d.name);
	const infos = sdb.getCollectionInfos();
	for (const info of infos) {
		if (info.name.startsWith("system.")) continue;
		const options = info.options || {};
		const coll = sdb.getCollection(info.name);
		let stats = {};
		let indexes = [];
		if (info.type !== "view") {
			try { stats = coll.aggregate([{ $collStats: { storageStats: {} } }]).toArray()[0].storageStats || {}; } catch (e) {}
			try { indexes = coll.getIndexes(); } catch (e) {}
		}
		const sizes = stats.indexSizes || {};
		collections.push({
			database: d.name,
			name: info.name,
			type: info.type || "collection",
			count: Number(stats.count || 0),
			size: Number(stats.size || 0),
			storageSize: Number(stats.storageSize || 0),
			avgObjSize: Number(stats.avgObjSize || 0),
			indexSize: Number(stats.totalIndexSize || 0),
			capped: !!options.capped,
			validator: json(options.validator),
			validationLevel: options.validationLevel || null,
			validationAction: options.validationAction || null,
			viewOn: options.viewOn || null,
			pipeline: json(options.pipeline),
			indexes: indexes.map((ix) => ({
				name: ix.name,
				key: json(ix.key),
				fields: Object.entries(ix.key).map(([field, dir]) => ({ field, direction: String(dir) })),
				unique: !!ix.unique,
				sparse: !!ix.sparse,
				hidden: !!ix.hidden,
				expireAfterSeconds: ix.expireAfterSeconds === undefined ? null : Number(ix.expireAfterSeconds),
				partialFilter: json(ix.partialFilterExpression),
				size: Number(sizes[ix.name] || 0),
			})),
		});
	}
}
({ version: db.version(), user: __in.user, replicaSet: !!db.hello().setName, databases: dbs, collections })
`,
	);

export const getMongoDocuments = (
	target: MongoTarget,
	q: MongoDocumentsQuery,
) =>
	query<MongoDocumentsResult>(
		target,
		`
const q = __in.q;
const coll = db.getSiblingDB(q.database).getCollection(q.collection);
const filter = EJSON.parse(q.filter, { relaxed: false });
const sort = {};
for (const s of q.sort) sort[s.field] = s.direction === "desc" ? -1 : 1;
if (!("_id" in sort)) sort._id = 1;
const docs = coll.find(filter, {}, { promoteValues: false }).sort(sort).skip(q.offset).limit(q.limit).toArray();
const total = coll.countDocuments(filter, { limit: q.countCap });
Object.assign(__oh.table(docs), { total, countCap: q.countCap })
`,
		{
			q: {
				...q,
				filter: toEjson(q.filter, "filter"),
				countCap: COUNT_CAP,
			},
		},
	);

/** Field paths and the types seen in a random sample of documents. */
export const sampleMongoFields = (
	target: MongoTarget,
	database: string,
	collection: string,
	size = 500,
) =>
	query<{ sampled: number; fields: MongoFieldStats[] }>(
		target,
		`
const coll = db.getSiblingDB(__in.database).getCollection(__in.collection);
const docs = coll.aggregate([{ $sample: { size: __in.size } }], { promoteValues: false }).toArray();
const fields = new Map();
const visit = (obj, prefix, depth) => {
	for (const key of Object.keys(obj)) {
		const path = prefix ? prefix + "." + key : key;
		const c = __oh.cell(obj[key]);
		let f = fields.get(path);
		if (!f) { f = { path, count: 0, types: {} }; fields.set(path, f); }
		f.count++;
		f.types[c.t] = (f.types[c.t] || 0) + 1;
		if (c.t === "object" && depth < 4) visit(obj[key], path, depth + 1);
	}
};
for (const d of docs) visit(d, "", 0);
({ sampled: docs.length, fields: [...fields.values()] })
`,
		{ database, collection, size },
	);

const FIELD_NAME = /^[^$.][^.]*$/;

export const applyMongoChanges = async (
	target: MongoTarget,
	database: string,
	collection: string,
	changes: MongoChange[],
) => {
	const ops = changes.map((change) => {
		const prepare = (cells: Record<string, MongoCell>) => {
			const out: Record<string, MongoCell> = {};
			for (const [field, cell] of Object.entries(cells)) {
				if (!FIELD_NAME.test(field)) {
					throw new MongoEditorError(
						`"${field}" can't be edited here; use the shell for field names with dots or a leading $.`,
					);
				}
				// Edited object and array cells arrive as text, possibly in shell
				// syntax; the shell side only reads canonical Extended JSON.
				out[field] =
					(cell.t === "object" || cell.t === "array" || cell.t === "other") &&
					cell.c === undefined
						? { ...cell, c: toEjson(cell.v ?? "", `value for "${field}"`) }
						: cell;
			}
			return out;
		};
		switch (change.kind) {
			case "insert":
				return { ...change, set: prepare(change.set) };
			case "update":
				return {
					...change,
					set: prepare(change.set),
					expect: Object.fromEntries(
						Object.entries(change.expect).map(([k, v]) => [
							k,
							v === null ? null : (prepare({ [k]: v })[k] ?? null),
						]),
					),
				};
			case "replace":
				return {
					...change,
					document: toEjson(change.document, "document"),
				};
			default:
				return change;
		}
	});

	return query<{ applied: number; transactional: boolean }>(
		target,
		`
const p = __in.apply;
const progress = { done: 0 };
const run = (coll) => {
	for (const op of p.ops) {
		const id = op.id === undefined ? undefined : EJSON.parse(op.id, { relaxed: false });
		const stale = (verb) => new Error("Couldn't " + verb + " the document with _id " + op.label + ": it changed or was deleted. Reload and try again.");
		if (op.kind === "insert") {
			coll.insertOne(__oh.doc(op.set));
		} else if (op.kind === "delete") {
			if (coll.deleteOne({ _id: id }).deletedCount !== 1) throw stale("delete");
		} else if (op.kind === "update") {
			const filter = { _id: id };
			for (const k of Object.keys(op.expect)) {
				filter[k] = op.expect[k] === null ? { $exists: false } : { $eq: __oh.value(k, op.expect[k]) };
			}
			const update = {};
			if (Object.keys(op.set).length > 0) update.$set = __oh.doc(op.set);
			if (op.unset.length > 0) update.$unset = Object.fromEntries(op.unset.map((k) => [k, ""]));
			if (coll.updateOne(filter, update).matchedCount !== 1) throw stale("update");
		} else if (op.kind === "replace") {
			const next = EJSON.parse(op.document, { relaxed: false });
			if (next._id === undefined) next._id = id;
			if (coll.replaceOne({ _id: id }, next).matchedCount !== 1) throw stale("replace");
		}
		progress.done++;
	}
};
let transactional = false;
if (db.hello().setName) {
	const session = db.getMongo().startSession();
	session.startTransaction();
	try {
		run(session.getDatabase(p.database).getCollection(p.collection));
		session.commitTransaction();
		transactional = true;
	} catch (e) {
		try { session.abortTransaction(); } catch (ignored) {}
		throw e;
	}
} else {
	try {
		run(db.getSiblingDB(p.database).getCollection(p.collection));
	} catch (e) {
		if (progress.done > 0) e.message = e.message + " (" + progress.done + " of " + p.ops.length + " changes before this one were saved)";
		throw e;
	}
}
({ applied: progress.done, transactional })
`,
		{ apply: { database, collection, ops } },
	);
};

const SHELL_COMMAND = /^(\s*)(use|show)\s+([^\s;]+)\s*;?\s*$/gm;

/**
 * Rewrites the script so its last expression's value is kept, the way the
 * interactive shell would print it. mongosh's own --json output can't
 * serialise cursors, so a final step reads them into a table instead.
 */
export const prepareMongoScript = (code: string) => {
	const source = code.replace(
		SHELL_COMMAND,
		(_, indent: string, command: string, arg: string) =>
			`${indent}${command}(${JSON.stringify(arg)});`,
	);
	let program: ReturnType<typeof parse>["program"];
	try {
		program = parse(source, {
			sourceType: "script",
			allowAwaitOutsideFunction: true,
			errorRecovery: false,
		}).program;
	} catch (error) {
		throw new MongoLiteralError(
			error instanceof Error ? error.message : String(error),
		);
	}
	const last = program.body.at(-1);
	// Ending on `void 0` stops mongosh from displaying the value itself, which
	// would use up a cursor's first batch before it can be read.
	if (
		last?.type !== "ExpressionStatement" ||
		last.start == null ||
		last.end == null ||
		last.expression.start == null ||
		last.expression.end == null
	) {
		return `${source}\n;void 0;`;
	}
	return `${source.slice(0, last.start)}globalThis.__ohResult = (${source.slice(
		last.expression.start,
		last.expression.end,
	)});${source.slice(last.end)}\n;void 0;`;
};

const MATERIALIZE = `
let __r = globalThis.__ohResult;
let __out;
if (__r !== undefined && __r !== null && __r.constructor && __r.constructor.name === "CommandResult") __r = __r.value;
if (__r === undefined) {
	__out = { kind: "none" };
} else if (__r !== null && typeof __r.hasNext === "function" && typeof __r.next === "function") {
	const docs = [];
	while (docs.length < __in.maxRows && __r.hasNext()) docs.push(__r.next());
	__out = Object.assign(__oh.table(docs), { kind: "documents", truncated: __r.hasNext() });
} else if (Array.isArray(__r) && __r.length > 0 && __r.every(__oh.isDocument)) {
	__out = Object.assign(__oh.table(__r.slice(0, __in.maxRows)), { kind: "documents", truncated: __r.length > __in.maxRows });
} else {
	let text;
	if (typeof __r === "string") text = __r;
	else {
		try { text = EJSON.stringify(__r, undefined, 2, { relaxed: true }); }
		catch (e) {
			text = typeof __r.getFullName === "function" ? __r.getFullName()
				: typeof __r.getName === "function" ? __r.getName()
				: require("util").inspect(__r, { depth: 1 });
		}
	}
	__out = { kind: "value", text };
}
Object.assign(__out, { durationMs: Date.now() - __oh.start })
`;

export const runMongoScript = async (
	target: MongoTarget,
	code: string,
	{ maxRows = 1000, timeoutMs = 120_000 } = {},
): Promise<MongoScriptResult> => {
	let prepared: string;
	try {
		prepared = prepareMongoScript(code);
	} catch (error) {
		return {
			status: "error",
			error: error instanceof Error ? error.message : String(error),
			output: [],
			result: { kind: "none" },
			durationMs: null,
			notices: "",
		};
	}
	const run = await runMongosh(
		target,
		[prepared, MATERIALIZE],
		{ maxRows },
		{
			timeoutMs,
		},
	);
	if (run.error) {
		return {
			status: "error",
			error: run.error,
			output: run.output,
			result: { kind: "none" },
			durationMs: run.elapsed,
			notices: run.notices,
		};
	}
	const { durationMs, ...result } = run.value as MongoScriptValue & {
		durationMs: number;
	};
	return {
		status: "success",
		error: null,
		output: run.output,
		result: result as MongoScriptValue,
		durationMs,
		notices: run.notices,
	};
};
