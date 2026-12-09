import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	colorBackgroundContainerHeader,
	colorBorderDividerDefault,
	colorTextStatusError,
} from "@cloudscape-design/design-tokens";
import { type EditorView, keymap, Prec } from "@uiw/react-codemirror";
import { useEffect, useMemo, useRef, useState } from "react";
import { CodeEditor } from "~/components/shared/code-editor";
import type { RedisRunResult } from "./redis-code";
import { useRedisEditor } from "./redis-context";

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

// Commands that add, rename or remove keys leave the key list out of date.
const KEYSPACE_CHANGE =
	/^\s*(set|setnx|setex|psetex|mset|msetnx|getset|getdel|getex|del|unlink|rename|renamenx|copy|move|restore|expire|pexpire|expireat|pexpireat|persist|flushdb|flushall|swapdb|hset|hsetnx|hmset|hdel|lpush|rpush|lpushx|rpushx|lpop|rpop|lmove|rpoplpush|lrem|ltrim|sadd|srem|spop|smove|sinterstore|sunionstore|sdiffstore|zadd|zrem|zpopmin|zpopmax|zremrangebyrank|zremrangebyscore|zremrangebylex|zunionstore|zinterstore|zdiffstore|zrangestore|xadd|xdel|xtrim|incr|incrby|incrbyfloat|decr|decrby|append|setrange|json\.\w+|ts\.\w+|bf\.\w+|cf\.\w+|vadd|vrem|eval|evalsha|fcall|multi|exec)\b/im;

export const RedisConsole = ({
	initial,
	nonce,
}: {
	/** Commands pushed in from elsewhere in the editor; replace the draft when `nonce` changes. */
	initial: string;
	nonce: number;
}) => {
	const { redisId, db, canWrite, run, refreshOverview, refreshKeys } =
		useRedisEditor();
	const prefix = `openhost:redis-editor:${redisId}`;
	const draftKey = `${prefix}:draft`;
	const historyKey = `${prefix}:history`;

	const [text, setText] = useState(
		() => read(draftKey) ?? "PING\nDBSIZE\nINFO keyspace",
	);
	const [running, setRunning] = useState(false);
	const [result, setResult] = useState<RedisRunResult | null>(null);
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
		const commands = selectedText() || text;
		if (!commands.trim() || running) return;
		setRunning(true);
		setError(null);
		try {
			const output = await run(commands);
			setResult(output);
			const nextHistory = [
				commands.trim(),
				...history.filter((h) => h !== commands.trim()),
			].slice(0, HISTORY_SIZE);
			setHistory(nextHistory);
			write(historyKey, JSON.stringify(nextHistory));
			if (KEYSPACE_CHANGE.test(commands)) {
				refreshKeys();
				await refreshOverview();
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
				header="Running commands needs permission to change services"
			>
				The editor signs in with the database password, so only members who can
				change services can run commands. You can still browse keys and values.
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
						items={history.map((commands, i) => ({
							id: String(i),
							text: commands.replace(/\s+/g, " ").slice(0, 80),
						}))}
						onItemClick={({ detail }) =>
							setText(history[Number(detail.id)] ?? "")
						}
					>
						History
					</ButtonDropdown>
				</SpaceBetween>
				<Box variant="small" color="text-body-secondary">
					Runs in database <b>{db}</b>
					{result ? ` · ${result.durationMs} ms` : ""}
				</Box>
			</div>
			<div
				style={{
					border: `1px solid ${colorBorderDividerDefault}`,
					borderRadius: 8,
					overflow: "hidden",
				}}
			>
				<CodeEditor
					language="shell"
					value={text}
					onChange={setText}
					extraExtensions={extensions}
					onCreateEditor={(view) => {
						viewRef.current = view;
					}}
					height="200px"
					wrapperClassName="h-[200px]"
				/>
			</div>
			<Box variant="small" color="text-body-secondary">
				One command per line, quoted like in redis-cli (
				<Box variant="code">SET "my key" "two words"</Box>). Ctrl+Enter
				(⌘+Enter) runs the selection, or everything when nothing is selected.
				Lines starting with # are skipped. SUBSCRIBE and MONITOR can't run here
				because they never finish.
			</Box>
			{error && (
				<Alert type="error" header="Couldn't run the commands">
					<span style={{ whiteSpace: "pre-wrap" }}>{error}</span>
				</Alert>
			)}
			{result && (
				<div
					style={{
						border: `1px solid ${colorBorderDividerDefault}`,
						borderRadius: 8,
						overflow: "auto",
						maxHeight: "calc(100vh - 640px)",
						minHeight: 160,
					}}
				>
					{result.results.map((r, i) => (
						<div
							key={`${r.line}-${i}`}
							style={{
								borderTop:
									i === 0
										? undefined
										: `1px solid ${colorBorderDividerDefault}`,
							}}
						>
							<div
								style={{
									background: colorBackgroundContainerHeader,
									padding: "4px 12px",
									fontFamily: "monospace",
									fontSize: 12,
									whiteSpace: "pre-wrap",
									wordBreak: "break-all",
								}}
							>
								<span style={{ opacity: 0.6 }}>{r.line}&gt; </span>
								{r.command}
							</div>
							<pre
								style={{
									margin: 0,
									padding: "6px 12px 10px",
									fontSize: 12,
									whiteSpace: "pre-wrap",
									wordBreak: "break-all",
									color: r.error ? colorTextStatusError : undefined,
								}}
							>
								{r.output || "(no output)"}
								{r.truncated ? "\n… output cut short" : ""}
							</pre>
						</div>
					))}
					{result.stopped && (
						<Box padding="s" color="text-status-error">
							<span style={{ whiteSpace: "pre-wrap" }}>{result.stopped}</span>
						</Box>
					)}
				</div>
			)}
		</SpaceBetween>
	);
};
