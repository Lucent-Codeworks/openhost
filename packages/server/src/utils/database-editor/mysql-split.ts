import { type SplitStatement, SqlSplitError } from "./sql-split";

/**
 * Splits MySQL/MariaDB text into statements the way the mysql client does,
 * including `DELIMITER` lines (used around procedure and trigger bodies),
 * which are consumed rather than returned. Backslashes outside literals are
 * client commands and are rejected.
 */
export const splitMysqlSql = (text: string): SplitStatement[] => {
	const statements: SplitStatement[] = [];
	let delimiter = ";";
	let buffer = "";
	let bufferLine = 1;
	let line = 1;
	let i = 0;

	const flush = () => {
		const sql = buffer.trim();
		if (sql && stripMysqlComments(sql).trim()) {
			const leading = buffer.length - buffer.trimStart().length;
			statements.push({
				sql,
				line: bufferLine + (buffer.slice(0, leading).match(/\n/g)?.length ?? 0),
			});
		}
		buffer = "";
		bufferLine = line;
	};

	while (i < text.length) {
		if (!buffer.trim()) {
			const lineEnd = text.indexOf("\n", i);
			const rest = text.slice(i, lineEnd === -1 ? text.length : lineEnd);
			const command = /^\s*delimiter\s+(\S+)\s*$/i.exec(rest);
			if (command?.[1]) {
				delimiter = command[1];
				buffer = "";
				i = lineEnd === -1 ? text.length : lineEnd + 1;
				if (lineEnd !== -1) line++;
				bufferLine = line;
				continue;
			}
		}

		const ch = text[i] as string;
		const next = text[i + 1];

		if (text.startsWith(delimiter, i)) {
			i += delimiter.length;
			flush();
			continue;
		}
		if (ch === "\n") {
			line++;
			buffer += ch;
			i++;
			continue;
		}
		if (
			(ch === "-" && next === "-" && /[\s]|^$/.test(text[i + 2] ?? "")) ||
			ch === "#"
		) {
			const end = text.indexOf("\n", i);
			const stop = end === -1 ? text.length : end;
			buffer += text.slice(i, stop);
			i = stop;
			continue;
		}
		if (ch === "/" && next === "*") {
			const end = text.indexOf("*/", i + 2);
			const stop = end === -1 ? text.length : end + 2;
			const chunk = text.slice(i, stop);
			line += chunk.match(/\n/g)?.length ?? 0;
			buffer += chunk;
			i = stop;
			continue;
		}
		if (ch === "'" || ch === '"' || ch === "`") {
			let j = i + 1;
			while (j < text.length) {
				if (ch !== "`" && text[j] === "\\") {
					j += 2;
					continue;
				}
				if (text[j] === ch) {
					if (text[j + 1] === ch) {
						j += 2;
						continue;
					}
					break;
				}
				j++;
			}
			const chunk = text.slice(i, j + 1);
			line += chunk.match(/\n/g)?.length ?? 0;
			buffer += chunk;
			i = j + 1;
			continue;
		}
		if (ch === "\\") {
			throw new SqlSplitError(
				`mysql client commands (backslash commands) aren't supported (line ${line}).`,
			);
		}
		buffer += ch;
		i++;
	}
	flush();
	return statements;
};

export const stripMysqlComments = (sql: string) =>
	sql.replace(/\/\*(?!!)[\s\S]*?\*\//g, "").replace(/(--\s|#)[^\n]*/g, "");
