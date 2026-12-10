import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { colorBorderDividerDefault } from "@cloudscape-design/design-tokens";
import { type EditorView, keymap, Prec } from "@uiw/react-codemirror";
import { useEffect, useMemo, useRef, useState } from "react";
import { CodeEditor } from "~/components/shared/code-editor";
import type { MongoScriptResult } from "./mongo-code";
import { useMongoEditor } from "./mongo-context";
import { MongoResults } from "./mongo-results";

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

// Scripts that change collections or indexes leave the tree out of date.
const STRUCTURE_CHANGE =
	/\b(createCollection|createView|drop|dropDatabase|renameCollection|createIndex|createIndexes|dropIndex|dropIndexes|hideIndex|unhideIndex|collMod|insertOne|insertMany|deleteMany|deleteOne)\b|show\s+dbs/;

export const MongoShell = ({
	initial,
	nonce,
}: {
	/** Code pushed in from elsewhere in the editor; replaces the draft when `nonce` changes. */
	initial: string;
	nonce: number;
}) => {
	const { mongoId, database, canWrite, run, refreshCatalog } = useMongoEditor();
	const prefix = `openhost:mongo-editor:${mongoId}`;
	const draftKey = `${prefix}:draft`;
	const historyKey = `${prefix}:history`;

	const [text, setText] = useState(
		() => read(draftKey) ?? "db.getCollectionNames()",
	);
	const [maxRows, setMaxRows] = useState(1000);
	const [running, setRunning] = useState(false);
	const [result, setResult] = useState<MongoScriptResult | null>(null);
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

	const selectedText = () => {
		const view = viewRef.current;
		if (!view) return "";
		return view.state.selection.ranges
			.map((r) => view.state.sliceDoc(r.from, r.to))
			.join("\n")
			.trim();
	};

	const execute = async () => {
		const script = selectedText() || text;
		if (!script.trim() || running) return;
		setRunning(true);
		setError(null);
		try {
			const output = await run(script, { maxRows });
			setResult(output);
			const nextHistory = [
				script.trim(),
				...history.filter((h) => h !== script.trim()),
			].slice(0, HISTORY_SIZE);
			setHistory(nextHistory);
			write(historyKey, JSON.stringify(nextHistory));
			if (output.status === "success" && STRUCTURE_CHANGE.test(script)) {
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
				header="Running shell code needs permission to change services"
			>
				The editor connects as the database's root user, so only members who can
				change services can run code. You can still browse documents and
				structure.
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
					<ButtonDropdown
						disabled={history.length === 0}
						items={history.map((script, i) => ({
							id: String(i),
							text: script.replace(/\s+/g, " ").slice(0, 80),
						}))}
						onItemClick={({ detail }) =>
							setText(history[Number(detail.id)] ?? "")
						}
					>
						History
					</ButtonDropdown>
				</SpaceBetween>
				<div className="flex flex-wrap items-center gap-4">
					<Box variant="small" color="text-body-secondary">
						<code>db</code> is <b>{database}</b>
					</Box>
					<Select
						selectedOption={{
							value: String(maxRows),
							label: `Show up to ${maxRows.toLocaleString()} documents`,
						}}
						options={MAX_ROWS.map((n) => ({
							value: String(n),
							label: `Show up to ${n.toLocaleString()} documents`,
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
					language="javascript"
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
				selected. The value of the last line is shown below; print() output is
				collected too. Pick a database in the tree to change what{" "}
				<code>db</code> starts as.
			</Box>
			{error && (
				<Alert type="error" header="Couldn't run the script">
					{error}
				</Alert>
			)}
			{result && <MongoResults result={result} height={400} />}
		</SpaceBetween>
	);
};
