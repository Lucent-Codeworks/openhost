import * as vscode from "vscode";
import { OpenhostClient, OpenhostError } from "./client";
import { envUri } from "./env-fs";
import type { InstanceStore } from "./instances";
import type { Logs } from "./logs";
import {
	consolePath,
	idInput,
	KINDS,
	type ServiceRef,
	type ServiceTarget,
} from "./services";
import { openContainerTerminal } from "./terminal";
import type { InstanceNode, Node, OpenhostTree, ServiceNode } from "./tree";

export const registerCommands = (
	context: vscode.ExtensionContext,
	store: InstanceStore,
	tree: OpenhostTree,
	logs: Logs,
) => {
	const register = (id: string, run: (...args: never[]) => unknown) =>
		context.subscriptions.push(
			vscode.commands.registerCommand(id, async (...args: never[]) => {
				try {
					await run(...args);
				} catch (err) {
					vscode.window.showErrorMessage(`openhost: ${(err as Error).message}`);
				}
			}),
		);

	const lifecycle = async (
		service: ServiceTarget,
		verb: string,
		procedure: string,
		input: (s: ServiceTarget) => Promise<object> | object = idInput,
	) => {
		const client = await store.client(service.instanceId);
		await vscode.window.withProgress(
			{
				location: vscode.ProgressLocation.Notification,
				title: `${verb} ${service.name}…`,
			},
			async () => client.mutate(procedure, await input(service)),
		);
		tree.refreshInstance(service.instanceId);
	};

	const withAppName = async (s: ServiceTarget) => {
		const client = await store.client(s.instanceId);
		const { appName } = await client.query<{ appName: string }>(
			`${s.kind}.one`,
			idInput(s),
		);
		return { ...idInput(s), appName };
	};

	const deployAndFollow = async (
		service: ServiceTarget,
		procedure: "deploy" | "redeploy",
	) => {
		const startedAt = Date.now();
		await lifecycle(
			service,
			procedure === "deploy" ? "Deploying" : "Redeploying",
			`${service.kind}.${procedure}`,
		);
		if (KINDS[service.kind].hasDeployments) {
			await logs.followNextDeployment(service, startedAt);
		}
	};

	register("openhost.addInstance", async () => {
		const url = await vscode.window.showInputBox({
			title: "Add openhost instance (1/3)",
			prompt: "URL of the openhost console",
			placeHolder: "https://openhost.example.com",
			ignoreFocusOut: true,
			validateInput: (v) => {
				try {
					const u = new URL(v);
					return u.protocol === "https:" || u.protocol === "http:"
						? undefined
						: "Use an http:// or https:// URL";
				} catch {
					return "Enter a full URL, including https://";
				}
			},
		});
		if (!url) return;

		const apiKey = await vscode.window.showInputBox({
			title: "Add openhost instance (2/3)",
			prompt:
				"API key. Create one in the console under Settings > Profile > API Keys.",
			password: true,
			ignoreFocusOut: true,
			validateInput: (v) => (v.trim() ? undefined : "Paste an API key"),
		});
		if (!apiKey) return;

		await verifyKey(url, apiKey.trim());

		const name = await vscode.window.showInputBox({
			title: "Add openhost instance (3/3)",
			prompt: "Display name",
			value: new URL(url).hostname,
			ignoreFocusOut: true,
		});
		if (name === undefined) return;

		await store.add(name || new URL(url).hostname, url, apiKey.trim());
	});

	register("openhost.refresh", (node?: Node) => tree.refresh(node));

	register("openhost.removeInstance", async (node: InstanceNode) => {
		const ok = await vscode.window.showWarningMessage(
			`Remove ${node.instance.name}? Its stored API key is deleted from this machine. Nothing changes on the server.`,
			{ modal: true },
			"Remove",
		);
		if (ok === "Remove") await store.remove(node.instance.id);
	});

	register("openhost.setApiKey", async (node: InstanceNode) => {
		const apiKey = await vscode.window.showInputBox({
			title: `New API key for ${node.instance.name}`,
			password: true,
			ignoreFocusOut: true,
		});
		if (!apiKey) return;
		await verifyKey(node.instance.url, apiKey.trim());
		await store.setApiKey(node.instance.id, apiKey.trim());
	});

	register("openhost.openInBrowser", async (node: Node) => {
		const path = consolePathFor(node);
		if (!path) return;
		const instance = store.get(instanceIdOf(node) ?? "");
		if (instance) {
			await vscode.env.openExternal(vscode.Uri.parse(`${instance.url}${path}`));
		}
	});

	register("openhost.deploy", (node: ServiceNode) =>
		deployAndFollow(node.service, "deploy"),
	);
	register("openhost.redeploy", (node: ServiceNode) =>
		deployAndFollow(node.service, "redeploy"),
	);

	register("openhost.start", (node: ServiceNode) =>
		lifecycle(node.service, "Starting", `${node.service.kind}.start`),
	);

	register("openhost.stop", async (node: ServiceNode) => {
		if (
			vscode.workspace.getConfiguration("openhost").get("confirmStop", true)
		) {
			const ok = await vscode.window.showWarningMessage(
				`Stop ${node.service.name}? It stops serving traffic until you start it again.`,
				{ modal: true },
				"Stop",
			);
			if (ok !== "Stop") return;
		}
		await lifecycle(node.service, "Stopping", `${node.service.kind}.stop`);
	});

	register("openhost.reload", (node: ServiceNode) =>
		lifecycle(
			node.service,
			"Reloading",
			`${node.service.kind}.reload`,
			withAppName,
		),
	);

	register("openhost.showLogs", (node: ServiceNode) =>
		logs.showContainerLogs(node.service),
	);

	register("openhost.openTerminal", (node: ServiceNode) =>
		openContainerTerminal(store, node.service),
	);

	register("openhost.showDeployments", (node: ServiceNode) =>
		logs.pickDeployment(node.service),
	);

	// Applications and compose rebuild from their current source, so new commits
	// aren't shipped along with the env change. Databases only have deploy;
	// reload restarts the old container and would keep the old variables.
	register("openhost.applyEnvironment", (service: ServiceTarget) =>
		deployAndFollow(
			service,
			KINDS[service.kind].hasDeployments ? "redeploy" : "deploy",
		),
	);

	register("openhost.editEnvironment", async (node: ServiceNode) => {
		const doc = await vscode.workspace.openTextDocument(envUri(node.service));
		await vscode.window.showTextDocument(doc, { preview: false });
	});

	register("openhost.copyId", async (node: Node) => {
		const id =
			node.type === "service"
				? node.service.id
				: node.type === "project"
					? node.project.projectId
					: node.type === "environment"
						? node.environment.environmentId
						: node.type === "server"
							? node.server.serverId
							: undefined;
		if (id) {
			await vscode.env.clipboard.writeText(id);
			vscode.window.setStatusBarMessage(`Copied ${id}`, 3000);
		}
	});
};

const verifyKey = async (url: string, apiKey: string) => {
	try {
		await new OpenhostClient(url, apiKey).query("user.get");
	} catch (err) {
		if (err instanceof OpenhostError && err.status === 401) {
			throw new Error("That API key was rejected. Check it and try again.");
		}
		throw err;
	}
};

const instanceIdOf = (node: Node): string | undefined => {
	switch (node.type) {
		case "instance":
			return node.instance.id;
		case "service":
			return node.service.instanceId;
		case "project":
		case "environment":
		case "servers":
		case "server":
			return node.instanceId;
		default:
			return undefined;
	}
};

const consolePathFor = (node: Node): string | undefined => {
	switch (node.type) {
		case "instance":
			return "/dashboard/projects";
		case "project": {
			const env = node.defaultEnvironment;
			return env
				? `/dashboard/project/${node.project.projectId}/environment/${env.environmentId}`
				: "/dashboard/projects";
		}
		case "environment":
			return `/dashboard/project/${node.projectId}/environment/${node.environment.environmentId}`;
		case "service":
			return consolePath(node.service);
		default:
			return undefined;
	}
};
