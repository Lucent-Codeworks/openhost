import Box from "@cloudscape-design/components/box";
import Spinner from "@cloudscape-design/components/spinner";
import { useMemo } from "react";
import type { EnvironmentService } from "~/components/dashboard/project/environment-services";
import { api, type RouterOutputs } from "~/utils/api";
import { StatusIndicator, type StatusType } from "../status-indicator";

export type ComposeContainer =
	RouterOutputs["docker"]["getContainersByAppNameMatch"][number];
export type ComposeHealth = RouterOutputs["docker"]["getComposeHealth"][string];

// Docker container states and Swarm task states share this one table.
export const containerStatus = (
	container: ComposeContainer,
): { type: StatusType; label: string } => {
	const state = container.state.toLowerCase();
	switch (state) {
		case "running":
			return { type: "success", label: "Running" };
		case "exited": {
			const code = /Exited \((\d+)\)/.exec(container.status)?.[1];
			return code && code !== "0"
				? { type: "error", label: `Exited (${code})` }
				: { type: "stopped", label: "Exited" };
		}
		case "restarting":
			return { type: "warning", label: "Restarting" };
		case "dead":
		case "failed":
		case "rejected":
			return { type: "error", label: state === "dead" ? "Dead" : "Failed" };
		case "created":
		case "new":
		case "pending":
		case "assigned":
		case "accepted":
		case "preparing":
		case "starting":
			return { type: "in-progress", label: "Starting" };
		default:
			return {
				type: "stopped",
				label: state.charAt(0).toUpperCase() + state.slice(1),
			};
	}
};

/**
 * Health for every compose in the list, one request per server rather than
 * one per row.
 */
export const useComposeHealth = (services: EnvironmentService[]) => {
	const groups = useMemo(() => {
		const byServer = new Map<
			string,
			NonNullable<EnvironmentService["compose"]>[]
		>();
		for (const service of services) {
			if (!service.compose) continue;
			const key = service.serverId ?? "";
			byServer.set(key, [...(byServer.get(key) ?? []), service.compose]);
		}
		return [...byServer];
	}, [services]);

	const results = api.useQueries((t) =>
		groups.map(([serverId, projects]) =>
			t.docker.getComposeHealth({
				serverId: serverId || undefined,
				projects,
			}),
		),
	);

	const health = new Map<string, ComposeHealth>();
	for (const result of results) {
		for (const [appName, entry] of Object.entries(result.data ?? {})) {
			health.set(appName, entry);
		}
	}
	return {
		get: (service: EnvironmentService) =>
			service.compose ? health.get(service.compose.appName) : undefined,
		isPending: results.some((result) => result.isPending),
	};
};

export const healthStatus = (
	health: ComposeHealth,
): { type: StatusType; label: string } => {
	if (health.total === 0) return { type: "stopped", label: "Not running" };
	const label = `${health.running} of ${health.total} running`;
	if (health.failed > 0) return { type: "error", label };
	if (health.running === health.total) return { type: "success", label };
	return { type: "warning", label };
};

export const ComposeRuntime = ({
	health,
	loading,
}: {
	health: ComposeHealth | undefined;
	loading: boolean;
}) => {
	if (!health) {
		return loading ? <Spinner /> : <Box color="text-status-inactive">-</Box>;
	}
	const status = healthStatus(health);
	return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
};

export type ContainersState =
	| { status: "pending" }
	| { status: "error" }
	| { status: "done"; containers: ComposeContainer[] };

/**
 * Containers of the expanded compose services only, so collapsed rows cost
 * no request.
 */
export const useExpandedContainers = (expanded: EnvironmentService[]) => {
	const composes = expanded.filter((service) => service.compose);
	const results = api.useQueries((t) =>
		composes.map((service) =>
			t.docker.getContainersByAppNameMatch({
				appName: service.compose?.appName ?? "",
				appType: service.compose?.composeType,
				serverId: service.serverId ?? undefined,
			}),
		),
	);
	const byService = new Map<string, ContainersState>();
	composes.forEach((service, index) => {
		const result = results[index];
		byService.set(
			service.id,
			!result || result.isPending
				? { status: "pending" }
				: result.isError
					? { status: "error" }
					: { status: "done", containers: result.data ?? [] },
		);
	});
	return byService;
};
