import { RotateCw } from "lucide-react";
import type { EnvironmentService } from "~/components/dashboard/project/environment-services";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { api, type RouterOutputs } from "~/utils/api";
import { KeyValueGrid } from "../key-value-grid";
import { StatusIndicator, type StatusType } from "../status-indicator";

type Container = RouterOutputs["docker"]["getContainersByAppNameMatch"][number];

// Expanded rows poll so "what's running" stays current without a reload;
// collapsed rows don't query at all.
const REFRESH_MS = 15_000;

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

const COMPOSE_TYPE_LABEL = {
	"docker-compose": "Docker Compose",
	stack: "Swarm stack",
} as const;

export const ComposeContainers = ({
	service,
}: {
	service: EnvironmentService;
}) => {
	const compose = service.compose;
	const { data, isPending, isFetching, isError, refetch } =
		api.docker.getContainersByAppNameMatch.useQuery(
			{
				appName: compose?.appName ?? "",
				appType: compose?.composeType,
				serverId: service.serverId ?? undefined,
			},
			{ enabled: !!compose?.appName, refetchInterval: REFRESH_MS },
		);

	if (!compose) return null;
	const isStack = compose.composeType === "stack";
	const containers = data ?? [];
	const running = containers.filter((c) => c.state === "running").length;

	return (
		<div className="flex flex-col gap-3 py-1">
			<div className="flex items-start justify-between gap-4">
				<KeyValueGrid
					columns={4}
					className="flex-1"
					items={[
						{
							label: "Compose type",
							value: COMPOSE_TYPE_LABEL[compose.composeType],
						},
						{
							label: "Project name",
							value: (
								<code className="font-mono text-xs">{compose.appName}</code>
							),
						},
						{
							label: isStack ? "Tasks running" : "Containers running",
							value: isPending ? (
								<Skeleton className="h-4 w-12" />
							) : (
								`${running} of ${containers.length}`
							),
						},
						{ label: "Server", value: service.serverName ?? "openhost host" },
					]}
				/>
				<Button
					variant="ghost"
					size="icon-sm"
					onClick={() => refetch()}
					disabled={isFetching}
					aria-label={`Refresh containers for ${service.name}`}
				>
					<RotateCw className={isFetching ? "animate-spin" : undefined} />
				</Button>
			</div>

			{isPending ? (
				<Skeleton className="h-16 w-full" />
			) : isError ? (
				<StatusIndicator type="error">
					Couldn't load containers for this compose.
				</StatusIndicator>
			) : containers.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					Nothing is running. Deploy this compose to start its services.
				</p>
			) : (
				<div className="overflow-x-auto rounded-md border bg-background">
					<table
						className="w-full text-sm"
						aria-label={`${isStack ? "Tasks" : "Containers"} in ${service.name}`}
					>
						<thead className="bg-muted/50">
							<tr className="border-b text-left text-xs font-bold text-muted-foreground">
								<th scope="col" className="h-8 px-3">
									Service
								</th>
								<th scope="col" className="px-3">
									Status
								</th>
								<th scope="col" className="px-3">
									Image
								</th>
								<th scope="col" className="px-3">
									Details
								</th>
								{isStack && (
									<th scope="col" className="px-3">
										Node
									</th>
								)}
								<th scope="col" className="px-3">
									Container ID
								</th>
							</tr>
						</thead>
						<tbody>
							{containers.map((container) => {
								const status = containerStatus(container);
								return (
									<tr
										key={container.containerId || container.name}
										className="border-b last:border-0"
									>
										<th
											scope="row"
											className="px-3 py-1.5 text-left font-semibold"
											title={container.name}
										>
											{container.service || container.name}
										</th>
										<td className="px-3 py-1.5 whitespace-nowrap">
											<StatusIndicator type={status.type}>
												{status.label}
											</StatusIndicator>
										</td>
										<td className="max-w-64 truncate px-3 py-1.5 font-mono text-xs">
											{container.image || "-"}
										</td>
										<td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">
											{container.status || "-"}
										</td>
										{isStack && (
											<td className="px-3 py-1.5 whitespace-nowrap">
												{("node" in container &&
													typeof container.node === "string" &&
													container.node) ||
													"-"}
											</td>
										)}
										<td className="px-3 py-1.5 font-mono text-xs text-muted-foreground">
											{container.containerId.slice(0, 12) || "-"}
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			)}
		</div>
	);
};
