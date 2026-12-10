export type XmlResultSet = {
	columns: string[];
	rows: (string | null)[][];
};

const decode = (value: string) =>
	value.replace(
		/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi,
		(_, entity: string) => {
			switch (entity.toLowerCase()) {
				case "lt":
					return "<";
				case "gt":
					return ">";
				case "amp":
					return "&";
				case "quot":
					return '"';
				case "apos":
					return "'";
				default:
					return String.fromCodePoint(
						entity[1] === "x" || entity[1] === "X"
							? Number.parseInt(entity.slice(2), 16)
							: Number.parseInt(entity.slice(1), 10),
					);
			}
		},
	);

const TOKEN =
	/<resultset\b[^>]*>|<\/resultset>|<row>|<\/row>|<field name="([^"]*)"( xsi:nil="true")?\s*\/>|<field name="([^"]*)">([^<]*)<\/field>/g;

/**
 * Parses the result sets the mysql/mariadb client prints with `--xml`. The
 * client escapes `<`, `>`, `&` and `"` in values, so a token scan is enough.
 */
export const parseMysqlXml = (text: string): XmlResultSet[] => {
	const sets: XmlResultSet[] = [];
	let set: XmlResultSet | null = null;
	let row: (string | null)[] | null = null;
	let names: string[] = [];
	for (const match of text.matchAll(TOKEN)) {
		const token = match[0];
		if (token.startsWith("<resultset")) {
			set = { columns: [], rows: [] };
			sets.push(set);
		} else if (token === "</resultset>") {
			set = null;
		} else if (token === "<row>") {
			row = [];
			names = [];
		} else if (token === "</row>") {
			if (set && row) {
				if (set.columns.length === 0) set.columns = names;
				set.rows.push(row);
			}
			row = null;
		} else if (row) {
			if (match[1] !== undefined) {
				names.push(decode(match[1]));
				row.push(match[2] ? null : "");
			} else {
				names.push(decode(match[3] ?? ""));
				row.push(decode(match[4] ?? ""));
			}
		}
	}
	return sets;
};
