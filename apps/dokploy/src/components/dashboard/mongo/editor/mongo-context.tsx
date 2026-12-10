import { createContext, useContext } from "react";
import type {
	CollectionRef,
	MongoCatalog,
	MongoScriptResult,
} from "./mongo-code";

export type MongoView = "documents" | "structure" | "shell" | "aggregation";

export type MongoEditorContextValue = {
	mongoId: string;
	/** The database `db` starts on in scripts: the one picked in the tree. */
	database: string;
	catalog: MongoCatalog | undefined;
	catalogLoading: boolean;
	refreshCatalog: () => Promise<unknown>;
	canWrite: boolean;
	collection: CollectionRef | null;
	selectCollection: (ref: CollectionRef | null, view?: MongoView) => void;
	selectDatabase: (name: string) => void;
	setView: (view: MongoView) => void;
	/** Opens the shell with this script. */
	openInShell: (script: string) => void;
	/** Runs a mongosh script; rejects only when the request itself fails. */
	run: (
		script: string,
		options?: { maxRows?: number },
	) => Promise<MongoScriptResult>;
	/** Set by the documents view so leaving a collection can warn about unsaved edits. */
	setDirty: (dirty: boolean) => void;
};

export const MongoEditorContext = createContext<MongoEditorContextValue | null>(
	null,
);

export const useMongoEditor = () => {
	const value = useContext(MongoEditorContext);
	if (!value) throw new Error("useMongoEditor must be used inside the editor");
	return value;
};
