import * as vscode from "vscode";
import type { OpenhostClient } from "./client";
import { idInput, type ServiceRef } from "./services";

export interface Container {
	containerId: string;
	name: string;
	state: string;
	status: string;
	service?: string;
	image?: string;
}

interface ServiceDetails {
	appName: string;
	serverId: string | null;
	composeType?: "docker-compose" | "stack";
}

export interface PickedContainer {
	container: Container;
	serverId: string | null;
}

export interface ContainerQuery {
	/** Stopped containers can't take a shell, but their logs explain why they stopped. */
	includeStopped?: boolean;
}

export const listContainers = async (
	client: OpenhostClient,
	service: ServiceRef,
	{ includeStopped = false }: ContainerQuery = {},
): Promise<{ containers: Container[]; serverId: string | null }> => {
	const details = await client.query<ServiceDetails>(
		`${service.kind}.one`,
		idInput(service),
	);
	const isCompose = service.kind === "compose";
	const all = await client.query<Container[]>(
		"docker.getContainersByAppNameMatch",
		{
			appName: details.appName,
			appType: isCompose
				? (details.composeType ?? "docker-compose")
				: undefined,
			serverId: details.serverId ?? undefined,
		},
	);
	// Without appType the server matches names by prefix, so "api" would also
	// return "api-worker"; Swarm task containers are named "<appName>.<slot>.<task>".
	const owned = (c: Container) =>
		isCompose ||
		c.name === details.appName ||
		c.name.startsWith(`${details.appName}.`);
	const running = (c: Container) => c.state === "running";
	return {
		containers: all
			.filter(
				(c) => c.containerId && owned(c) && (includeStopped || running(c)),
			)
			.sort((a, b) => Number(running(b)) - Number(running(a))),
		serverId: details.serverId,
	};
};

export const pickContainer = async (
	client: OpenhostClient,
	service: ServiceRef,
	query: ContainerQuery = {},
): Promise<PickedContainer | undefined> => {
	const { containers, serverId } = await vscode.window.withProgress(
		{
			location: vscode.ProgressLocation.Window,
			title: `Finding containers for ${service.name}…`,
		},
		() => listContainers(client, service, query),
	);
	if (containers.length === 0) {
		throw new Error(
			query.includeStopped
				? `${service.name} has no containers. Deploy it first.`
				: `${service.name} has no running containers. Deploy or start it first.`,
		);
	}
	const [only] = containers;
	if (containers.length === 1 && only) return { container: only, serverId };

	const picked = await vscode.window.showQuickPick(
		containers.map((c) => ({
			label: `${c.state === "running" ? "$(pass-filled)" : "$(circle-slash)"} ${c.service || c.name}`,
			description: c.status,
			detail: `${c.name} · ${c.image ?? ""}`.replace(/ · $/, ""),
			container: c,
		})),
		{ title: `Containers of ${service.name}`, matchOnDetail: true },
	);
	return picked && { container: picked.container, serverId };
};
