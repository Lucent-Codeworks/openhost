import { createContext, useContext } from "react";
import type { RedisOverview, RedisRunResult, RedisText } from "./redis-code";

export type RedisView = "keys" | "console" | "server";

export type RedisEditorContextValue = {
	redisId: string;
	db: number;
	selectDb: (db: number) => void;
	overview: RedisOverview | undefined;
	refreshOverview: () => Promise<unknown>;
	canWrite: boolean;
	selectedKey: RedisText | null;
	selectKey: (key: RedisText | null) => void;
	/** Bumped after changes that add, rename or remove keys. */
	keysVersion: number;
	refreshKeys: () => void;
	setView: (view: RedisView) => void;
	/** Opens the console with these commands. */
	openInConsole: (commands: string) => void;
	/** Runs commands in the selected database; rejects only when the request fails. */
	run: (commands: string) => Promise<RedisRunResult>;
	/** Set by the value editors so switching keys can warn about unsaved edits. */
	setDirty: (dirty: boolean) => void;
};

export const RedisEditorContext = createContext<RedisEditorContextValue | null>(
	null,
);

export const useRedisEditor = () => {
	const value = useContext(RedisEditorContext);
	if (!value) throw new Error("useRedisEditor must be used inside the editor");
	return value;
};
