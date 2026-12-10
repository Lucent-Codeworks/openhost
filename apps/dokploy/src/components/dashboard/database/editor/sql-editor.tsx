import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Toggle from "@cloudscape-design/components/toggle";
import { colorBorderDividerDefault } from "@cloudscape-design/design-tokens";
import type { SQLNamespace } from "@codemirror/lang-sql";
import { type EditorView, keymap, Prec } from "@uiw/react-codemirror";
import { useEffect, useMemo, useRef, useState } from "react";
import { CodeEditor } from "~/components/shared/code-editor";
import { useEditor } from "./editor-context";
import { ScriptResults } from "./script-results";
import type { ScriptResult } from "./sql";

const MAX_ROWS = [100, 1000, 5000, 10000];
const HISTORY_SIZE = 30;

const read = (key: string) => {
	try {
		return window.localStorage.getItem(key);
	} catch {
		return null;
	}
};

const write = (key: string, value: string) => {
	try {
		window.localStorage.setItem(key, value);
	} catch {}
};

const SCHEMA_CHANGE =
	/^(CREATE|ALTER|DROP|COMMENT|GRANT|REVOKE|TRUNCATE|REFRESH)\b/;

export const SqlEditor = ({
	initial,
	nonce,
}: {
	/** Text pushed in from elsewhere in the editor; replaces the draft when `nonce` changes. */
	initial: string;
	nonce: number;
}) => {
	const {
		serviceId,
		dialect,
		database,
		catalog,
		canWrite,
		run,
		refreshCatalog,
	} = useEditor();
	// Postgres keeps its original key prefix so existing drafts survive.
	const prefix = `openhost:${dialect.engine === "postgres" ? "pg" : dialect.engine}-editor:${serviceId}`;
	const draftKey = `${prefix}:${database}:draft`;
	const historyKey = `${prefix}:history`;

	const [text, setText] = useState(() => read(draftKey) ?? "SELECT 1;");
	const [transaction, setTransaction] = useState(false);
	const [maxRows, setMaxRows] = useState(1000);
	const [running, setRunning] = useState(false);
	const [result, setResult] = useState<ScriptResult | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [history, setHistory] = useState<string[]>(() => {
		try {
			return JSON.parse(read(historyKey) ?? "[]") as string[];
		} catch {
			return [];
		}
	});
	const viewRef = useRef<EditorView | null>(null);
	const runRef = useRef<() => void>(() => {});

	useEffect(() => {
		if (nonce > 0) setText(initial);
	}, [nonce]);

	useEffect(() => {
		write(draftKey, text);
	}, [draftKey, text]);

	const schema = useMemo<SQLNamespace>(() => {
		const namespace: Record<string, Record<string, string[]>> = {};
		for (const column of catalog?.columns ?? []) {
			const tables = namespace[column.schema] ?? {};
			namespace[column.schema] = tables;
			const list = tables[column.table] ?? [];
			tables[column.table] = list;
			list.push(column.name);
		}
		return namespace;
	}, [catalog]);

	const selectedText = () => {
		const view = viewRef.current;
		if (!view) return "";
		return view.state.selection.ranges
			.map((r) => view.state.sliceDoc(r.from, r.to))
			.join("\n")
			.trim();
	};

	const execute = async (prefix = "") => {
		const sql = selectedText() || text;
		if (!sql.trim() || running) return;
		setRunning(true);
		setError(null);
		try {
			const output = await run(`${prefix}${sql}`, { transaction, maxRows });
			setResult(output);
			const nextHistory = [
				sql.trim(),
				...history.filter((h) => h !== sql.trim()),
			].slice(0, HISTORY_SIZE);
			setHistory(nextHistory);
			write(historyKey, JSON.stringify(nextHistory));
			if (
				output.statements.some(
					(s) => s.status === "success" && SCHEMA_CHANGE.test(s.command ?? ""),
				)
			) {
				await refreshCatalog();
			}
		} catch (e) {
			setResult(null);
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setRunning(false);
		}
	};
	runRef.current = () => void execute();

	const extensions = useMemo(
		() => [
			Prec.highest(
				keymap.of([
					{
						key: "Mod-Enter",
						run: () => {
							runRef.current();
							return true;
						},
					},
				]),
			),
		],
		[],
	);

	if (!canWrite) {
		return (
			<Alert
				type="info"
				header="Running SQL needs permission to change services"
			>
				The database user can change anything, so only members who can change
				services can run SQL. You can still browse data and structure.
			</Alert>
		);
	}

	return (
		<SpaceBetween size="m">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<SpaceBetween direction="horizontal" size="xs">
					<Button
						variant="primary"
						iconName="caret-right-filled"
						loading={running}
						onClick={() => void execute()}
					>
						Run
					</Button>
					<Button onClick={() => void execute("EXPLAIN ")} disabled={running}>
						Explain
					</Button>
					<ButtonDropdown
						disabled={history.length === 0}
						items={history.map((sql, i) => ({
							id: String(i),
							text: sql.replace(/\s+/g, " ").slice(0, 80),
						}))}
						onItemClick={({ detail }) =>
							setText(history[Number(detail.id)] ?? "")
						}
					>
						History
					</ButtonDropdown>
				</SpaceBetween>
				<div className="flex flex-wrap items-center gap-4">
					<Toggle
						checked={transaction}
						onChange={({ detail }) => setTransaction(detail.checked)}
					>
						Run in a transaction
					</Toggle>
					<Select
						selectedOption={{
							value: String(maxRows),
							label: `Show up to ${maxRows.toLocaleString()} rows`,
						}}
						options={MAX_ROWS.map((n) => ({
							value: String(n),
							label: `Show up to ${n.toLocaleString()} rows`,
						}))}
						onChange={({ detail }) =>
							setMaxRows(Number(detail.selectedOption.value))
						}
					/>
				</div>
			</div>
			<div
				style={{
					border: `1px solid ${colorBorderDividerDefault}`,
					borderRadius: 8,
					overflow: "hidden",
				}}
			>
				<CodeEditor
					language="sql"
					sqlSchema={schema}
					sqlDialect={dialect.codemirror}
					sqlDefaultSchema={dialect.defaultSchema(catalog)}
					value={text}
					onChange={setText}
					extraExtensions={extensions}
					onCreateEditor={(view) => {
						viewRef.current = view;
					}}
					height="260px"
					wrapperClassName="h-[260px]"
				/>
			</div>
			<Box variant="small" color="text-body-secondary">
				Ctrl+Enter (⌘+Enter) runs the selection, or everything when nothing is
				selected. Separate statements with semicolons.
			</Box>
			{error && (
				<Alert type="error" header="Couldn't run the query">
					{error}
				</Alert>
			)}
			{result && <ScriptResults result={result} height={400} />}
		</SpaceBetween>
	);
};
