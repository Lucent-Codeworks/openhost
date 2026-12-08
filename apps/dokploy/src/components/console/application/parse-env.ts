export type EnvEntry = { key: string; value: string; line: number };

const ASSIGNMENT = /^(?:export\s+)?([^=\s#][^=]*?)\s*=(.*)$/;

/**
 * Reads .env text for display only; what's saved is always the raw text.
 * Handles comments, `export`, quotes and double-quoted values that span
 * lines. A line that isn't an assignment is listed as a key with no value so
 * nothing in the file is hidden from the table.
 */
export const parseEnv = (text: string): EnvEntry[] => {
	const lines = text.split(/\r?\n/);
	const entries: EnvEntry[] = [];

	for (let i = 0; i < lines.length; i++) {
		const trimmed = lines[i]!.trim();
		if (!trimmed || trimmed.startsWith("#")) continue;

		const match = ASSIGNMENT.exec(trimmed);
		if (!match) {
			entries.push({ key: trimmed, value: "", line: i + 1 });
			continue;
		}
		const key = match[1]!.trim();
		let value = match[2]!.trim();
		const line = i + 1;

		const quote = value[0];
		if (quote === '"' || quote === "'" || quote === "`") {
			const close = value.indexOf(quote, 1);
			if (close > 0) {
				value = value.slice(1, close);
			} else if (quote === '"') {
				const parts = [value.slice(1)];
				let closed = false;
				while (i + 1 < lines.length) {
					i++;
					const next = lines[i]!;
					const end = next.indexOf('"');
					if (end >= 0) {
						parts.push(next.slice(0, end));
						closed = true;
						break;
					}
					parts.push(next);
				}
				value = closed ? parts.join("\n") : `"${parts.join("\n")}`;
			}
		} else {
			const comment = value.search(/\s#/);
			if (comment >= 0) value = value.slice(0, comment).trim();
		}
		entries.push({ key, value, line });
	}
	return entries;
};
