/** Parses RFC 4180 CSV as psql's `--csv` writes it. */
export const parseCsv = (text: string): string[][] => {
	const records: string[][] = [];
	let record: string[] = [];
	let field = "";
	let quoted = false;
	let i = 0;

	while (i < text.length) {
		const ch = text[i];
		if (quoted) {
			if (ch === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i += 2;
					continue;
				}
				quoted = false;
				i++;
				continue;
			}
			field += ch;
			i++;
			continue;
		}
		if (ch === '"') {
			quoted = true;
		} else if (ch === ",") {
			record.push(field);
			field = "";
		} else if (ch === "\n" || ch === "\r") {
			if (ch === "\r" && text[i + 1] === "\n") i++;
			record.push(field);
			records.push(record);
			record = [];
			field = "";
		} else {
			field += ch;
		}
		i++;
	}
	if (field !== "" || record.length > 0) {
		record.push(field);
		records.push(record);
	}
	return records;
};
