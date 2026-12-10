import { parseExpression } from "@babel/parser";
import type { Node } from "@babel/types";

export class MongoLiteralError extends Error {}

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

const UUID_RE =
	/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

const stringArg = (node: Node | undefined, fn: string): string => {
	if (node?.type === "StringLiteral") return node.value;
	if (node?.type === "TemplateLiteral" && node.expressions.length === 0) {
		return node.quasis
			.map((q: { value: { cooked?: string | null } }) => q.value.cooked ?? "")
			.join("");
	}
	throw new MongoLiteralError(`${fn}() takes a string`);
};

const numberText = (node: Node | undefined, fn: string): string => {
	if (node?.type === "NumericLiteral") return String(node.value);
	if (
		node?.type === "UnaryExpression" &&
		node.operator === "-" &&
		node.argument.type === "NumericLiteral"
	) {
		return String(-node.argument.value);
	}
	return stringArg(node, fn);
};

const dateValue = (node: Node | undefined, fn: string): Json => {
	const ms =
		node === undefined
			? Date.now()
			: node.type === "NumericLiteral"
				? node.value
				: Date.parse(stringArg(node, fn));
	if (!Number.isFinite(ms))
		throw new MongoLiteralError(`${fn}(): invalid date`);
	return { $date: { $numberLong: String(Math.trunc(ms)) } };
};

const call = (name: string, args: Node[]): Json => {
	switch (name) {
		case "ObjectId": {
			const hex = stringArg(args[0], name);
			if (!/^[0-9a-f]{24}$/i.test(hex)) {
				throw new MongoLiteralError("ObjectId() takes 24 hex characters");
			}
			return { $oid: hex.toLowerCase() };
		}
		case "ISODate":
		case "Date":
			return dateValue(args[0], name);
		case "NumberInt":
		case "Int32": {
			const text = numberText(args[0], name);
			if (!/^-?\d+$/.test(text)) {
				throw new MongoLiteralError(`${name}() takes an integer`);
			}
			return { $numberInt: text };
		}
		case "NumberLong":
		case "Long": {
			const text = numberText(args[0], name);
			if (!/^-?\d+$/.test(text)) {
				throw new MongoLiteralError(`${name}() takes an integer`);
			}
			return { $numberLong: text };
		}
		case "NumberDecimal":
		case "Decimal128":
			return { $numberDecimal: numberText(args[0], name) };
		case "Double": {
			const value = Number(numberText(args[0], name));
			if (!Number.isFinite(value)) {
				throw new MongoLiteralError("Double() takes a number");
			}
			return { $numberDouble: String(value) };
		}
		case "UUID": {
			const text = stringArg(args[0], name);
			if (!UUID_RE.test(text)) throw new MongoLiteralError("Invalid UUID");
			return {
				$binary: {
					base64: Buffer.from(text.replaceAll("-", ""), "hex").toString(
						"base64",
					),
					subType: "04",
				},
			};
		}
		case "RegExp":
			return {
				$regularExpression: {
					pattern: stringArg(args[0], name),
					options: args[1] ? stringArg(args[1], name) : "",
				},
			};
		default:
			throw new MongoLiteralError(`${name}() isn't supported here`);
	}
};

const convert = (node: Node): Json => {
	switch (node.type) {
		case "ObjectExpression": {
			const out: { [key: string]: Json } = {};
			for (const prop of node.properties) {
				if (prop.type !== "ObjectProperty" || prop.computed) {
					throw new MongoLiteralError("Only plain keys are allowed");
				}
				const key =
					prop.key.type === "Identifier"
						? prop.key.name
						: prop.key.type === "StringLiteral"
							? prop.key.value
							: prop.key.type === "NumericLiteral"
								? String(prop.key.value)
								: null;
				if (key === null) throw new MongoLiteralError("Unsupported key");
				out[key] = convert(prop.value);
			}
			return out;
		}
		case "ArrayExpression":
			return node.elements.map((el) => {
				if (!el || el.type === "SpreadElement") {
					throw new MongoLiteralError("Empty or spread array items");
				}
				return convert(el);
			});
		case "StringLiteral":
			return node.value;
		case "TemplateLiteral":
			return stringArg(node, "template");
		case "NumericLiteral":
			return node.value;
		case "BooleanLiteral":
			return node.value;
		case "NullLiteral":
			return null;
		case "RegExpLiteral":
			return {
				$regularExpression: { pattern: node.pattern, options: node.flags },
			};
		case "UnaryExpression":
			if (node.operator === "-" && node.argument.type === "NumericLiteral") {
				return -node.argument.value;
			}
			break;
		case "Identifier":
			if (node.name === "Infinity") return { $numberDouble: "Infinity" };
			if (node.name === "NaN") return { $numberDouble: "NaN" };
			break;
		case "CallExpression":
		case "NewExpression":
			if (node.callee.type === "Identifier") {
				return call(node.callee.name, node.arguments as Node[]);
			}
			break;
	}
	throw new MongoLiteralError(
		`Unsupported syntax at ${node.loc?.start.line ?? 1}:${(node.loc?.start.column ?? 0) + 1}`,
	);
};

/**
 * Turns shell-style literal text such as `{ _id: ObjectId("…"), n: { $gt: 1 } }`
 * into Extended JSON without evaluating it, so read-only users can filter
 * without running code inside the database container.
 */
export const shellLiteralToEjson = (text: string): string => {
	const trimmed = text.trim();
	if (!trimmed) return "{}";
	let node: Node;
	try {
		node = parseExpression(trimmed, { errorRecovery: false });
	} catch (error) {
		throw new MongoLiteralError(
			error instanceof Error ? error.message : String(error),
		);
	}
	return JSON.stringify(convert(node));
};
