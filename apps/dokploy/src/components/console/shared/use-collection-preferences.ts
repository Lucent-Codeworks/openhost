import type { CollectionPreferencesProps } from "@cloudscape-design/components/collection-preferences";
import { useEffect, useState } from "react";

export type Preferences = {
	pageSize: number;
	contentDisplay: readonly CollectionPreferencesProps.ContentDisplayItem[];
};

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100].map((value) => ({
	value,
	label: `${value} rows`,
}));

const storageKey = (tableId: string) => `openhost-collection:${tableId}`;

// Columns added after a browser saved its layout are appended visible, and
// columns that no longer exist are dropped.
const merge = (
	saved: Partial<Preferences>,
	defaults: Preferences,
): Preferences => {
	const known = new Set(defaults.contentDisplay.map((c) => c.id));
	const kept = (saved.contentDisplay ?? []).filter((c) => known.has(c.id));
	const keptIds = new Set(kept.map((c) => c.id));
	return {
		pageSize: PAGE_SIZE_OPTIONS.some((o) => o.value === saved.pageSize)
			? (saved.pageSize as number)
			: defaults.pageSize,
		contentDisplay: [
			...kept,
			...defaults.contentDisplay.filter((c) => !keptIds.has(c.id)),
		],
	};
};

/** Table page size and column layout, remembered per browser. */
export const useCollectionPreferences = (
	tableId: string,
	defaults: Preferences,
) => {
	const [preferences, setPreferences] = useState(defaults);

	// Defaults are a fresh literal each render, so only the id reloads.
	useEffect(() => {
		try {
			const raw = localStorage.getItem(storageKey(tableId));
			if (raw) setPreferences(merge(JSON.parse(raw), defaults));
		} catch {}
	}, [tableId]);

	const update = (next: CollectionPreferencesProps.Preferences) => {
		const value = merge(next as Partial<Preferences>, defaults);
		setPreferences(value);
		try {
			localStorage.setItem(storageKey(tableId), JSON.stringify(value));
		} catch {}
	};

	return [preferences, update] as const;
};
