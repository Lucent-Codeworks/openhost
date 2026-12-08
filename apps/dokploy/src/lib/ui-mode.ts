import { useSyncExternalStore } from "react";

export type UiMode = "classic" | "console";

export const UI_MODE_COOKIE = "openhost-ui";
const DEFAULT_UI_MODE: UiMode = "classic";
const CHANGE_EVENT = "openhost-ui-change";

// Runs in <head> before first paint so the attribute (and any CSS keyed on it)
// is in place before hydration, the same trick next-themes uses for the theme.
export const uiModeScript = `(function(){try{var m=document.cookie.match(/(?:^|; )${UI_MODE_COOKIE}=(classic|console)/);document.documentElement.dataset.ui=m?m[1]:"${DEFAULT_UI_MODE}";}catch(e){}})();`;

const readUiMode = (): UiMode =>
	document.documentElement.dataset.ui === "console" ? "console" : "classic";

const subscribe = (onChange: () => void) => {
	window.addEventListener(CHANGE_EVENT, onChange);
	return () => window.removeEventListener(CHANGE_EVENT, onChange);
};

export const setUiMode = (mode: UiMode) => {
	document.cookie = `${UI_MODE_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`;
	document.documentElement.dataset.ui = mode;
	window.dispatchEvent(new Event(CHANGE_EVENT));
};

export const useUiMode = () => {
	const mode = useSyncExternalStore(
		subscribe,
		readUiMode,
		() => DEFAULT_UI_MODE,
	);
	return [mode, setUiMode] as const;
};
