export class SqlSplitError extends Error {}

export type SplitStatement = {
	sql: string;
	/** 1-based line of the statement's first character in the original text. */
	line: number;
};

const isIdentChar = (ch: string | undefined) => !!ch && /[A-Za-z0-9_]/.test(ch);

/**
 * Splits PostgreSQL text into statements at top-level semicolons, skipping
 * quotes, dollar quotes and comments. Backslashes outside literals would be
 * read by psql as meta-commands (`\!` runs a shell), so they are rejected.
 */
export const splitPostgresSql = (text: string): SplitStatement[] => {
	const statements: SplitStatement[] = [];
	let start = 0;
	let line = 1;
	let startLine = 1;
	let i = 0;
	let parenDepth = 0;

	const push = (end: number) => {
		const raw = text.slice(start, end);
		if (stripComments(raw).trim()) {
			const leading = raw.length - raw.trimStart().length;
			const before = raw.slice(0, leading);
			statements.push({
				sql: raw.trim(),
				line: startLine + (before.match(/\n/g)?.length ?? 0),
			});
		}
	};

	while (i < text.length) {
		const ch = text[i];
		const next = text[i + 1];

		if (ch === "\n") {
			line++;
			i++;
			continue;
		}
		if (ch === "-" && next === "-") {
			while (i < text.length && text[i] !== "\n") i++;
			continue;
		}
		if (ch === "/" && next === "*") {
			let depth = 1;
			i += 2;
			while (i < text.length && depth > 0) {
				if (text[i] === "\n") line++;
				if (text[i] === "/" && text[i + 1] === "*") {
					depth++;
					i += 2;
				} else if (text[i] === "*" && text[i + 1] === "/") {
					depth--;
					i += 2;
				} else {
					i++;
				}
			}
			continue;
		}
		if (ch === "'") {
			const escaped =
				(text[i - 1] === "E" || text[i - 1] === "e") &&
				!isIdentChar(text[i - 2]);
			i++;
			while (i < text.length) {
				if (text[i] === "\n") line++;
				if (escaped && text[i] === "\\") {
					i += 2;
					continue;
				}
				if (text[i] === "'") {
					if (text[i + 1] === "'") {
						i += 2;
						continue;
					}
					break;
				}
				i++;
			}
			i++;
			continue;
		}
		if (ch === '"') {
			i++;
			while (i < text.length) {
				if (text[i] === "\n") line++;
				if (text[i] === '"') {
					if (text[i + 1] === '"') {
						i += 2;
						continue;
					}
					break;
				}
				i++;
			}
			i++;
			continue;
		}
		if (ch === "$" && !isIdentChar(text[i - 1])) {
			const tag = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(text.slice(i));
			if (tag) {
				const close = text.indexOf(tag[0], i + tag[0].length);
				const end = close === -1 ? text.length : close + tag[0].length;
				line += text.slice(i, end).match(/\n/g)?.length ?? 0;
				i = end;
				continue;
			}
		}
		if (ch === "\\") {
			throw new SqlSplitError(
				`psql meta-commands (backslash commands) aren't supported (line ${line}).`,
			);
		}
		if (ch === "(") parenDepth++;
		if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);
		if (ch === ";" && parenDepth === 0) {
			push(i);
			start = i + 1;
			startLine = line;
		}
		i++;
	}
	push(text.length);
	return statements;
};

export const stripComments = (sql: string) =>
	sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");

/** The statement's leading keyword, upper-cased (`SELECT`, `WITH`, …). */
export const leadingKeyword = (sql: string) =>
	/^[\s(]*([A-Za-z]+)/.exec(stripComments(sql))?.[1]?.toUpperCase() ?? "";
