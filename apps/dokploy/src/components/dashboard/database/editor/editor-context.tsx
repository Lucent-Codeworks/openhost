import { createContext, useContext } from "react";
import type { Dialect } from "./dialect";
import type { Catalog, ScriptResult, TableRef } from "./sql";

export type EditorView = "data" | "structure" | "sql" | "builder";

export type EditorContextValue = {
	serviceId: string;
	dialect: Dialect;
	database: string;
	catalog: Catalog | undefined;
	catalogLoading: boolean;
	refreshCatalog: () => Promise<unknown>;
	canWrite: boolean;
	table: TableRef | null;
	selectTable: (table: TableRef | null, view?: EditorView) => void;
	setView: (view: EditorView) => void;
	/** Opens the SQL editor with this text. */
	openInSqlEditor: (sql: string) => void;
	/** Runs SQL as the database user; rejects only when the request fails. */
	run: (
		sql: string,
		options?: {
			transaction?: boolean;
			maxRows?: number;
			continueOnError?: boolean;
		},
	) => Promise<ScriptResult>;
	/** Set by the data view so leaving a table can warn about unsaved edits. */
	setDirty: (dirty: boolean) => void;
};

export const EditorContext = createContext<EditorContextValue | null>(null);

export const useEditor = () => {
	const value = useContext(EditorContext);
	if (!value) throw new Error("useEditor must be used inside the editor");
	return value;
};

/** The first failed statement's error, if any. */
export const scriptError = (result: ScriptResult) =>
	result.statements.find((s) => s.status === "error")?.error ?? null;
