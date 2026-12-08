import { useMemo } from "react";
import { ContainerActionsMenu } from "~/components/dashboard/docker/container-actions-menu";
import type { EnvironmentService } from "~/components/dashboard/project/environment-services";
import { Skeleton } from "~/components/ui/skeleton";
import { api, type RouterOutputs } from "~/utils/api";
import { ResourceChildMessage, ResourceChildRow } from "../resource-table";
import { StatusIndicator, type StatusType } from "../status-indicator";

type Container = RouterOutputs["docker"]["getContainersByAppNameMatch"][number];
export type ComposeHealth = RouterOutputs["docker"]["getComposeHealth"][string];

// Docker container states and Swarm task states share this one table.
const containerStatus = (
	container: Container,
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
		return loading ? (
			<Skeleton className="h-4 w-24" />
		) : (
			<span className="text-muted-foreground">-</span>
		);
	}
	const status = healthStatus(health);
	return (
		<StatusIndicator type={status.type} className="whitespace-nowrap">
			{status.label}
		</StatusIndicator>
	);
};

export const ComposeChildRows = ({
	service,
}: {
	service: EnvironmentService;
}) => {
	const utils = api.useUtils();
	const compose = service.compose;
	const input = {
		appName: compose?.appName ?? "",
		appType: compose?.composeType,
		serverId: service.serverId ?? undefined,
	};
	const { data, isPending, isError } =
		api.docker.getContainersByAppNameMatch.useQuery(input, {
			enabled: !!compose?.appName,
		});

	if (!compose) return null;
	const isStack = compose.composeType === "stack";

	const onActionComplete = () => {
		utils.docker.getContainersByAppNameMatch.invalidate(input);
		utils.docker.getComposeHealth.invalidate();
	};

	if (isPending) {
		return (
			<ResourceChildMessage>
				<Skeleton className="h-4 w-full max-w-sm" />
			</ResourceChildMessage>
		);
	}
	if (isError) {
		return (
			<ResourceChildMessage>
				<StatusIndicator type="error">
					Couldn't load the containers for {service.name}.
				</StatusIndicator>
			</ResourceChildMessage>
		);
	}
	if (!data || data.length === 0) {
		return (
			<ResourceChildMessage>
				<span className="text-muted-foreground">
					Nothing is running. Deploy {service.name} to start its services.
				</span>
			</ResourceChildMessage>
		);
	}

	return data.map((container, index) => {
		const status = containerStatus(container);
		const node =
			"node" in container && typeof container.node === "string"
				? container.node
				: undefined;
		return (
			<ResourceChildRow
				key={container.containerId || container.name}
				isLast={index === data.length - 1}
				cells={{
					name: (
						<div className="flex min-w-0 items-center gap-2">
							<span className="font-medium" title={container.name}>
								{container.service || container.name}
							</span>
							{container.image && (
								<span className="truncate font-mono text-xs text-muted-foreground">
									{container.image}
								</span>
							)}
							<ContainerActionsMenu
								container={{
									containerId: container.containerId,
									name: container.service || container.name,
								}}
								serverId={service.serverId ?? undefined}
								serviceId={service.id}
								onActionComplete={onActionComplete}
								triggerClassName="ml-auto size-6 shrink-0 p-0"
							/>
						</div>
					),
					type: isStack ? "Swarm task" : "Container",
					status: (
						<StatusIndicator type={status.type}>{status.label}</StatusIndicator>
					),
					runtime: (
						<span className="whitespace-nowrap text-muted-foreground">
							{container.status || "-"}
						</span>
					),
					server: isStack
						? node || "-"
						: (service.serverName ?? (
								<span className="text-muted-foreground">openhost host</span>
							)),
				}}
			/>
		);
	});
};
