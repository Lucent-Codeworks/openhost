import * as vscode from "vscode";
import type { OpenhostClient } from "./client";
import { pickContainer } from "./containers";
import type { InstanceStore } from "./instances";
import {
	type Deployment,
	idInput,
	KINDS,
	type ServiceRef,
	type ServiceTarget,
} from "./services";

const POLL_MS = 3000;
// Finished deployments stream their whole file at once; close after it goes quiet.
const IDLE_CLOSE_MS = 1500;

export class Logs implements vscode.Disposable {
	private readonly channels = new Map<string, vscode.OutputChannel>();
	private readonly streams = new Map<string, () => void>();

	constructor(private readonly store: InstanceStore) {}

	async showContainerLogs(service: ServiceRef): Promise<void> {
		const client = await this.store.client(service.instanceId);
		const tail = vscode.workspace
			.getConfiguration("openhost")
			.get<number>("logTail", 500);

		let input: Record<string, string | number> = { ...idInput(service), tail };
		let label = service.name;
		if (service.kind === "compose") {
			// Compose logs are per container, and the server checks the container belongs to this stack.
			const picked = await pickContainer(client, service, {
				includeStopped: true,
			});
			if (!picked) return;
			const { container } = picked;
			input = { ...input, containerId: container.containerId };
			label = `${service.name}/${container.service || container.name}`;
		}

		const channel = this.channel(`${label} (container)`);
		channel.clear();
		channel.show(true);
		channel.appendLine(`Fetching the last ${tail} lines…`);
		const logs = await client.query<string>(`${service.kind}.readLogs`, input);
		channel.clear();
		channel.append(logs || "(no output)\n");
	}

	async pickDeployment(service: ServiceRef): Promise<void> {
		const client = await this.store.client(service.instanceId);
		const deployments = await listDeployments(client, service);
		if (deployments.length === 0) {
			vscode.window.showInformationMessage(
				`${service.name} has no deployments yet.`,
			);
			return;
		}
		const picked = await vscode.window.showQuickPick(
			deployments.map((d) => ({
				label: `${statusGlyph(d.status)} ${d.title}`,
				description: new Date(d.createdAt).toLocaleString(),
				detail: d.errorMessage ?? d.description ?? undefined,
				deployment: d,
			})),
			{ title: `Deployments of ${service.name}`, matchOnDetail: true },
		);
		if (picked) await this.streamDeployment(service, picked.deployment);
	}

	/** Waits for the deployment that a deploy call just queued, then streams it. */
	async followNextDeployment(
		service: ServiceTarget,
		since: number,
	): Promise<void> {
		const client = await this.store.client(service.instanceId);
		for (let attempt = 0; attempt < 20; attempt++) {
			const [latest] = await listDeployments(client, service);
			if (latest && Date.parse(latest.createdAt) >= since - 5000) {
				await this.streamDeployment(service, latest);
				return;
			}
			await sleep(1000);
		}
		vscode.window.showWarningMessage(
			`The deployment of ${service.name} hasn't started yet. It may be queued; check Show Deployment Logs later.`,
		);
	}

	async streamDeployment(
		service: ServiceTarget,
		deployment: Deployment,
	): Promise<void> {
		const client = await this.store.client(service.instanceId);
		const name = `${service.name} (deploy)`;
		this.streams.get(name)?.();

		const channel = this.channel(name);
		channel.clear();
		channel.show(true);
		channel.appendLine(
			`▸ ${deployment.title} · ${new Date(deployment.createdAt).toLocaleString()}`,
		);

		const socket = client.socket("/listen-deployment", {
			logPath: deployment.logPath,
			serverId: deployment.serverId ?? undefined,
		});

		let finished = deployment.status !== "running";
		let idle: NodeJS.Timeout | undefined;
		const armIdle = () => {
			clearTimeout(idle);
			if (finished) idle = setTimeout(close, IDLE_CLOSE_MS);
		};

		const poll = finished
			? undefined
			: setInterval(async () => {
					try {
						const current = (await listDeployments(client, service)).find(
							(d) => d.deploymentId === deployment.deploymentId,
						);
						if (current && current.status !== "running") {
							finished = true;
							clearInterval(poll);
							armIdle();
							channel.appendLine(`\n▸ Deployment ${current.status}.`);
							if (current.status === "error") {
								vscode.window.showErrorMessage(
									`Deployment of ${service.name} failed.`,
								);
							}
							vscode.commands.executeCommand("openhost.refresh");
						}
					} catch {
						// Status polling is best effort; the log stream itself is what matters.
					}
				}, POLL_MS);

		function close() {
			clearInterval(poll);
			clearTimeout(idle);
			socket.close();
		}
		this.streams.set(name, close);

		socket.on("message", (data) => {
			channel.append(data.toString());
			armIdle();
		});
		socket.on("open", armIdle);
		socket.on("close", (code, reason) => {
			clearInterval(poll);
			clearTimeout(idle);
			if (this.streams.get(name) === close) this.streams.delete(name);
			if (code >= 4000) {
				channel.appendLine(`\n▸ Log stream closed: ${reason.toString()}`);
			}
		});
		socket.on("error", (err) => {
			channel.appendLine(`\n▸ Log stream error: ${err.message}`);
		});
	}

	private channel(name: string): vscode.OutputChannel {
		let channel = this.channels.get(name);
		if (!channel) {
			channel = vscode.window.createOutputChannel(`openhost: ${name}`, "log");
			this.channels.set(name, channel);
		}
		return channel;
	}

	dispose(): void {
		for (const close of this.streams.values()) close();
		for (const channel of this.channels.values()) channel.dispose();
	}
}

const listDeployments = async (
	client: OpenhostClient,
	service: ServiceTarget,
): Promise<Deployment[]> => {
	if (!KINDS[service.kind].hasDeployments) return [];
	const rows = await client.query<Deployment[]>("deployment.allByType", {
		id: service.id,
		type: service.kind,
	});
	return [...rows].sort(
		(a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
	);
};

const statusGlyph = (status: Deployment["status"]) => {
	switch (status) {
		case "running":
			return "$(loading~spin)";
		case "done":
			return "$(pass)";
		case "error":
			return "$(error)";
		default:
			return "$(circle-slash)";
	}
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
