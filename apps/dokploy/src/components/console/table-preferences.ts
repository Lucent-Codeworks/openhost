import { useEffect, useState } from "react";

export type TablePreferences = {
	pageSize: number;
	hiddenColumns: string[];
};

export const PAGE_SIZES = [10, 25, 50, 100];

const storageKey = (tableId: string) => `openhost-table:${tableId}`;

// Table layout is a per-browser convenience, so storage failures fall back
// to the defaults instead of surfacing an error.
const load = (tableId: string, defaults: TablePreferences) => {
	try {
		const raw = localStorage.getItem(storageKey(tableId));
		if (!raw) return defaults;
		const parsed = JSON.parse(raw) as Partial<TablePreferences>;
		return {
			pageSize: PAGE_SIZES.includes(parsed.pageSize ?? 0)
				? (parsed.pageSize as number)
				: defaults.pageSize,
			hiddenColumns: Array.isArray(parsed.hiddenColumns)
				? parsed.hiddenColumns.filter((c) => typeof c === "string")
				: defaults.hiddenColumns,
		};
	} catch {
		return defaults;
	}
};

export const useTablePreferences = (
	tableId: string,
	defaults: TablePreferences,
) => {
	const [preferences, setPreferences] = useState(defaults);

	// Defaults are a fresh literal on every render, so only the table id
	// triggers a reload from storage.
	useEffect(() => {
		setPreferences(load(tableId, defaults));
	}, [tableId]);

	const update = (next: TablePreferences) => {
		setPreferences(next);
		try {
			localStorage.setItem(storageKey(tableId), JSON.stringify(next));
		} catch {}
	};

	return [preferences, update] as const;
};
