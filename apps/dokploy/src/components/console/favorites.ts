import { useSyncExternalStore } from "react";

const STORAGE_KEY = "openhost-console-favorites";
const CHANGE_EVENT = "openhost-favorites-change";
const EMPTY: string[] = [];

let cached: { raw: string | null; urls: string[] } = { raw: null, urls: EMPTY };

// Favourites are a per-browser convenience, so storage failures (private
// windows, blocked site data) just mean no favourites.
const read = (): string[] => {
	let raw: string | null = null;
	try {
		raw = localStorage.getItem(STORAGE_KEY);
	} catch {
		return EMPTY;
	}
	if (raw === cached.raw) return cached.urls;
	let urls = EMPTY;
	try {
		const parsed: unknown = raw ? JSON.parse(raw) : [];
		if (Array.isArray(parsed)) {
			urls = parsed.filter((url): url is string => typeof url === "string");
		}
	} catch {}
	cached = { raw, urls };
	return urls;
};

const subscribe = (onChange: () => void) => {
	window.addEventListener(CHANGE_EVENT, onChange);
	window.addEventListener("storage", onChange);
	return () => {
		window.removeEventListener(CHANGE_EVENT, onChange);
		window.removeEventListener("storage", onChange);
	};
};

export const useFavorites = () => {
	const favorites = useSyncExternalStore(subscribe, read, () => EMPTY);
	const toggle = (url: string) => {
		const next = favorites.includes(url)
			? favorites.filter((u) => u !== url)
			: [...favorites, url];
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
		} catch {}
		window.dispatchEvent(new Event(CHANGE_EVENT));
	};
	return { favorites, toggle };
};
