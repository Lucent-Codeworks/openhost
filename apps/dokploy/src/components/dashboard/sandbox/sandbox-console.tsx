import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useCallback, useEffect, useRef, useState } from "react";

type Line = {
	kind: "cmd" | "stdout" | "stderr" | "exit" | "error" | "info";
	text: string;
};

type ServerMessage =
	| { type: "ready"; sandboxId: string }
	| { type: "stdout"; data: string }
	| { type: "stderr"; data: string }
	| { type: "exit"; exitCode: number; timedOut: boolean }
	| { type: "error"; message: string };

interface Props {
	sandboxId: string;
	enabled: boolean;
	workdir: string;
}

const lineClass: Record<Line["kind"], string> = {
	cmd: "font-semibold",
	stdout: "",
	stderr: "text-orange-500",
	exit: "italic opacity-70",
	error: "text-red-500",
	info: "opacity-70",
};

export const SandboxConsole = ({ sandboxId, enabled, workdir }: Props) => {
	const [lines, setLines] = useState<Line[]>([]);
	const [command, setCommand] = useState("");
	const [running, setRunning] = useState(false);
	const [connected, setConnected] = useState(false);
	const wsRef = useRef<WebSocket | null>(null);
	const outputRef = useRef<HTMLDivElement | null>(null);

	const append = useCallback((line: Line) => {
		setLines((prev) => {
			const last = prev[prev.length - 1];
			if (
				last &&
				(line.kind === "stdout" || line.kind === "stderr") &&
				last.kind === line.kind &&
				!last.text.endsWith("\n")
			) {
				return [...prev.slice(0, -1), { ...last, text: last.text + line.text }];
			}
			return [...prev, line];
		});
	}, []);

	useEffect(() => {
		if (!enabled) return;
		const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
		const ws = new WebSocket(
			`${protocol}//${window.location.host}/sandbox-exec?sandboxId=${sandboxId}`,
		);
		wsRef.current = ws;
		ws.onopen = () => setConnected(true);
		ws.onclose = (event) => {
			setConnected(false);
			setRunning(false);
			if (event.code >= 4000) {
				append({ kind: "error", text: event.reason || "Connection closed" });
			}
		};
		ws.onmessage = (event) => {
			let message: ServerMessage;
			try {
				message = JSON.parse(event.data);
			} catch {
				return;
			}
			if (message.type === "stdout")
				append({ kind: "stdout", text: message.data });
			else if (message.type === "stderr")
				append({ kind: "stderr", text: message.data });
			else if (message.type === "exit") {
				append({
					kind: "exit",
					text: message.timedOut
						? `[timed out, exit code ${message.exitCode}]`
						: `[exit code ${message.exitCode}]`,
				});
				setRunning(false);
			} else if (message.type === "error") {
				append({ kind: "error", text: message.message });
				setRunning(false);
			}
		};
		return () => {
			ws.close();
			wsRef.current = null;
		};
	}, [sandboxId, enabled, append]);

	useEffect(() => {
		outputRef.current?.scrollTo({ top: outputRef.current.scrollHeight });
	}, [lines]);

	const run = () => {
		const cmd = command.trim();
		const ws = wsRef.current;
		if (!cmd || !ws || ws.readyState !== WebSocket.OPEN || running) return;
		append({ kind: "cmd", text: `$ ${cmd}` });
		setRunning(true);
		setCommand("");
		ws.send(JSON.stringify({ type: "exec", cmd }));
	};

	const live = enabled && connected;

	return (
		<Container
			header={
				<Header
					variant="h2"
					info={
						<StatusIndicator
							type={!enabled ? "stopped" : connected ? "success" : "loading"}
						>
							{!enabled
								? "Sandbox isn't running"
								: connected
									? "Connected"
									: "Connecting"}
						</StatusIndicator>
					}
					actions={
						<Button onClick={() => setLines([])} disabled={lines.length === 0}>
							Clear
						</Button>
					}
				>
					Console
				</Header>
			}
		>
			<SpaceBetween size="s">
				<div
					ref={outputRef}
					className="h-[360px] overflow-auto rounded-lg border p-3 font-mono text-xs whitespace-pre-wrap break-words"
				>
					{lines.length === 0 ? (
						<span className="opacity-70">
							Commands run with `sh -c` inside {workdir}. Output streams here.
						</span>
					) : (
						lines.map((line, index) => (
							<div key={index} className={lineClass[line.kind]}>
								{line.text}
							</div>
						))
					)}
				</div>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						run();
					}}
				>
					<SpaceBetween direction="horizontal" size="xs">
						<div className="w-[min(40rem,70vw)]">
							<Input
								value={command}
								onChange={({ detail }) => setCommand(detail.value)}
								placeholder="echo hello"
								disabled={!live}
								autoComplete={false}
								ariaLabel="Command"
							/>
						</div>
						<Button
							variant="primary"
							iconName="caret-right-filled"
							loading={running}
							disabled={!live}
							onClick={run}
						>
							Run
						</Button>
					</SpaceBetween>
				</form>
			</SpaceBetween>
		</Container>
	);
};
