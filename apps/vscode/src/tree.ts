import * as vscode from "vscode";
import type { Instance, InstanceStore } from "./instances";
import {
	type EnvironmentSummary,
	KINDS,
	type ProjectSummary,
	type ServerSummary,
	type ServiceRef,
	STATUS_LABEL,
	servicesIn,
} from "./services";

export class InstanceNode extends vscode.TreeItem {
	readonly type = "instance";
	constructor(readonly instance: Instance) {
		super(instance.name, vscode.TreeItemCollapsibleState.Expanded);
		this.id = `instance:${instance.id}`;
		this.description = instance.url.replace(/^https?:\/\//, "");
		this.tooltip = instance.url;
		this.iconPath = new vscode.ThemeIcon("server-environment");
		this.contextValue = "instance";
	}
}

export class ProjectNode extends vscode.TreeItem {
	readonly type = "project";
	constructor(
		readonly instanceId: string,
		readonly project: ProjectSummary,
	) {
		super(project.name, vscode.TreeItemCollapsibleState.Collapsed);
		this.id = `project:${instanceId}:${project.projectId}`;
		const count = project.environments.reduce(
			(n, env) => n + servicesIn(instanceId, project.projectId, env).length,
			0,
		);
		this.description = `${count} service${count === 1 ? "" : "s"}`;
		this.tooltip = project.description || project.name;
		this.iconPath = new vscode.ThemeIcon("folder");
		this.contextValue = "project";
	}

	get defaultEnvironment(): EnvironmentSummary | undefined {
		return (
			this.project.environments.find((e) => e.isDefault) ??
			this.project.environments[0]
		);
	}
}

export class EnvironmentNode extends vscode.TreeItem {
	readonly type = "environment";
	constructor(
		readonly instanceId: string,
		readonly projectId: string,
		readonly environment: EnvironmentSummary,
	) {
		super(environment.name, vscode.TreeItemCollapsibleState.Collapsed);
		this.id = `environment:${instanceId}:${environment.environmentId}`;
		this.iconPath = new vscode.ThemeIcon(
			environment.isDefault ? "circle-large-filled" : "circle-large-outline",
		);
		this.contextValue = "environment";
	}
}

export class ServiceNode extends vscode.TreeItem {
	readonly type = "service";
	constructor(readonly service: ServiceRef) {
		super(service.name, vscode.TreeItemCollapsibleState.None);
		const info = KINDS[service.kind];
		const status = service.status ? STATUS_LABEL[service.status] : "Unknown";
		this.id = `service:${service.instanceId}:${service.kind}:${service.id}`;
		this.description = `${info.label} · ${status}`;
		this.tooltip = new vscode.MarkdownString(
			`**${service.name}**\n\n${info.label} · ${status}`,
		);
		this.iconPath = statusIcon(info.icon, service.status);
		this.contextValue = `service.${service.kind}`;
	}
}

export class ServersNode extends vscode.TreeItem {
	readonly type = "servers";
	constructor(readonly instanceId: string) {
		super("Servers", vscode.TreeItemCollapsibleState.Collapsed);
		this.id = `servers:${instanceId}`;
		this.iconPath = new vscode.ThemeIcon("vm");
		this.contextValue = "servers";
	}
}

export class ServerNode extends vscode.TreeItem {
	readonly type = "server";
	constructor(
		readonly instanceId: string,
		readonly server: ServerSummary,
	) {
		super(server.name, vscode.TreeItemCollapsibleState.None);
		this.id = `server:${instanceId}:${server.serverId}`;
		this.description = server.ipAddress;
		const active = server.serverStatus !== "inactive";
		this.tooltip = `${server.name} · ${server.ipAddress} · ${active ? "active" : "inactive"}${
			server.totalSum !== undefined ? ` · ${server.totalSum} services` : ""
		}`;
		this.iconPath = new vscode.ThemeIcon(
			"vm",
			active ? undefined : new vscode.ThemeColor("disabledForeground"),
		);
		this.contextValue = "server";
	}
}

export class MessageNode extends vscode.TreeItem {
	readonly type = "message";
	constructor(message: string, icon = "info") {
		super(message, vscode.TreeItemCollapsibleState.None);
		this.iconPath = new vscode.ThemeIcon(icon);
		this.contextValue = "message";
	}
}

export type Node =
	| InstanceNode
	| ProjectNode
	| EnvironmentNode
	| ServiceNode
	| ServersNode
	| ServerNode
	| MessageNode;

const statusIcon = (icon: string, status: ServiceRef["status"]) => {
	switch (status) {
		case "running":
			return new vscode.ThemeIcon("loading~spin");
		case "done":
			return new vscode.ThemeIcon(icon, new vscode.ThemeColor("charts.green"));
		case "error":
			return new vscode.ThemeIcon(icon, new vscode.ThemeColor("charts.red"));
		default:
			return new vscode.ThemeIcon(
				icon,
				new vscode.ThemeColor("disabledForeground"),
			);
	}
};

export class OpenhostTree implements vscode.TreeDataProvider<Node> {
	private readonly changed = new vscode.EventEmitter<Node | undefined>();
	readonly onDidChangeTreeData = this.changed.event;
	private readonly projects = new Map<string, Promise<ProjectSummary[]>>();

	constructor(private readonly store: InstanceStore) {
		store.onDidChange(() => this.refresh());
	}

	refresh(node?: Node): void {
		if (!node || node.type === "instance") {
			if (node) this.projects.delete(node.instance.id);
			else this.projects.clear();
		}
		this.changed.fire(node);
	}

	refreshInstance(instanceId: string): void {
		this.projects.delete(instanceId);
		this.changed.fire(undefined);
	}

	getTreeItem(node: Node): vscode.TreeItem {
		return node;
	}

	async getChildren(node?: Node): Promise<Node[]> {
		if (!node) return this.store.list().map((i) => new InstanceNode(i));

		try {
			switch (node.type) {
				case "instance":
					return await this.instanceChildren(node.instance.id);
				case "project": {
					const { environments, projectId } = node.project;
					// Most projects only have the default environment; skip that level.
					if (environments.length === 1 && environments[0]) {
						return serviceNodes(node.instanceId, projectId, environments[0]);
					}
					return environments.map(
						(env) => new EnvironmentNode(node.instanceId, projectId, env),
					);
				}
				case "environment":
					return serviceNodes(
						node.instanceId,
						node.projectId,
						node.environment,
					);
				case "servers": {
					const client = await this.store.client(node.instanceId);
					const servers = await client.query<ServerSummary[]>("server.all");
					return servers.length
						? servers.map((s) => new ServerNode(node.instanceId, s))
						: [new MessageNode("No remote servers")];
				}
				default:
					return [];
			}
		} catch (err) {
			return [new MessageNode((err as Error).message, "error")];
		}
	}

	async projectsFor(instanceId: string): Promise<ProjectSummary[]> {
		let pending = this.projects.get(instanceId);
		if (!pending) {
			pending = this.store
				.client(instanceId)
				.then((c) => c.query<ProjectSummary[]>("project.all"));
			pending.catch(() => this.projects.delete(instanceId));
			this.projects.set(instanceId, pending);
		}
		return pending;
	}

	private async instanceChildren(instanceId: string): Promise<Node[]> {
		const projects = await this.projectsFor(instanceId);
		const nodes: Node[] = projects.map((p) => new ProjectNode(instanceId, p));
		if (nodes.length === 0) nodes.push(new MessageNode("No projects"));
		nodes.push(new ServersNode(instanceId));
		return nodes;
	}
}

const serviceNodes = (
	instanceId: string,
	projectId: string,
	env: EnvironmentSummary,
): Node[] => {
	const services = servicesIn(instanceId, projectId, env);
	return services.length
		? services.map((s) => new ServiceNode(s))
		: [new MessageNode("No services")];
};
