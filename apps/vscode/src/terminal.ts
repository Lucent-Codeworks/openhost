import * as vscode from "vscode";
import WebSocket from "ws";
import type { OpenhostClient } from "./client";
import { pickContainer } from "./containers";
import type { InstanceStore } from "./instances";
import type { ServiceRef } from "./services";

export type Shell = "bash" | "sh" | "ash" | "zsh";

interface Target {
	containerId: string;
	serverId: string | null;
	serviceId: string;
	shell: Shell;
}

// A missing shell fails within the first second; later output is the session itself.
const SHELL_PROBE_MS = 3000;
const EXIT_PATTERN = /Container closed with code: (\d+)/;
const MISSING_SHELL = /executable file not found|no such file or directory/i;

const dim = (text: string) => `\x1b[2m${text}\x1b[0m`;
const red = (text: string) => `\x1b[31m${text}\x1b[0m`;

export const openContainerTerminal = async (
	store: InstanceStore,
	service: ServiceRef,
): Promise<void> => {
	const client = await store.client(service.instanceId);
	const picked = await pickContainer(client, service);
	if (!picked) return;

	const shell = vscode.workspace
		.getConfiguration("openhost")
		.get<Shell>("terminalShell", "bash");
	const label =
		picked.container.service && service.kind === "compose"
			? `${service.name}/${picked.container.service}`
			: service.name;

	const terminal = vscode.window.createTerminal({
		name: `openhost: ${label}`,
		iconPath: new vscode.ThemeIcon("terminal"),
		pty: new ContainerPty(client, {
			containerId: picked.container.containerId,
			serverId: picked.serverId,
			serviceId: service.id,
			shell,
		}),
	});
	terminal.show();
};

class ContainerPty implements vscode.Pseudoterminal {
	private readonly writer = new vscode.EventEmitter<string>();
	private readonly closer = new vscode.EventEmitter<number | undefined>();
	readonly onDidWrite = this.writer.event;
	readonly onDidClose = this.closer.event;

	private socket: WebSocket | undefined;
	private dimensions: vscode.TerminalDimensions | undefined;
	private ended = false;
	private disposed = false;

	constructor(
		private readonly client: OpenhostClient,
		private readonly target: Target,
	) {}

	open(dimensions: vscode.TerminalDimensions | undefined): void {
		this.dimensions = dimensions;
		this.writer.fire(
			dim(
				`Connecting to ${this.target.containerId} with ${this.target.shell}…\r\n`,
			),
		);
		this.connect(this.target.shell);
	}

	handleInput(data: string): void {
		if (this.ended) {
			this.closer.fire(undefined);
			return;
		}
		if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(data);
	}

	setDimensions(dimensions: vscode.TerminalDimensions): void {
		this.dimensions = dimensions;
		if (this.socket?.readyState === WebSocket.OPEN) {
			this.socket.send(
				JSON.stringify({
					type: "resize",
					cols: dimensions.columns,
					rows: dimensions.rows,
				}),
			);
		}
	}

	close(): void {
		this.disposed = true;
		this.socket?.close();
	}

	private connect(shell: Shell): void {
		const startedAt = Date.now();
		let early = "";
		let recent = "";

		const socket = this.client.socket("/docker-container-terminal", {
			containerId: this.target.containerId,
			serverId: this.target.serverId ?? undefined,
			serviceId: this.target.serviceId,
			activeWay: shell,
			cols: this.dimensions?.columns,
			rows: this.dimensions?.rows,
		});
		this.socket = socket;

		socket.on("message", (data) => {
			const text = data.toString();
			if (Date.now() - startedAt < SHELL_PROBE_MS) early += text;
			recent = (recent + text).slice(-512);
			// The server's own status lines use bare \n, which a terminal renders as a staircase.
			this.writer.fire(text.replace(/(?<!\r)\n/g, "\r\n"));
		});

		socket.on("error", (err) => {
			this.writer.fire(red(`\r\n${err.message}\r\n`));
		});

		socket.on("close", (code, reason) => {
			if (this.disposed || this.socket !== socket) return;
			this.socket = undefined;

			if (
				shell !== "sh" &&
				Date.now() - startedAt < SHELL_PROBE_MS &&
				MISSING_SHELL.test(early)
			) {
				this.writer.fire(
					dim(`\r\n${shell} isn't installed in this container; using sh.\r\n`),
				);
				this.connect("sh");
				return;
			}

			const exit = EXIT_PATTERN.exec(recent);
			if (exit?.[1] === "0") {
				this.closer.fire(0);
				return;
			}

			if (code >= 4000) {
				this.writer.fire(
					red(`\r\n${reason.toString() || "Connection refused"}\r\n`),
				);
			} else if (!exit) {
				this.writer.fire(
					red(
						"\r\nConnection closed. Check that your API key can access this service.\r\n",
					),
				);
			}
			this.ended = true;
			this.writer.fire(dim("\r\nPress any key to close this terminal.\r\n"));
		});
	}
}
