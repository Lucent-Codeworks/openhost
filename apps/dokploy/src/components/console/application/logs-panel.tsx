import { RotateCw } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { resolveContainerSelection } from "~/components/dashboard/docker/logs/utils";
import { AlertBlock } from "~/components/shared/alert-block";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";
import { Container, ContainerHeader } from "../container";
import { KeyValueGrid } from "../key-value-grid";
import { SearchSelect } from "../search-select";
import { StatusIndicator, type StatusType } from "../status-indicator";

const DockerLogs = lazy(() =>
	import("~/components/dashboard/docker/logs/docker-logs-id").then((m) => ({
		default: m.DockerLogsId,
	})),
);

type Source = "native" | "swarm";

const SOURCES: { id: Source; label: string; description: string }[] = [
	{
		id: "native",
		label: "Containers",
		description:
			"Containers on the application's server, including stopped ones.",
	},
	{
		id: "swarm",
		label: "Swarm tasks",
		description: "Every replica of the service, on whichever node it runs.",
	},
];

const stateStatus = (state: string): StatusType => {
	switch (state) {
		case "running":
		case "ready":
			return "success";
		case "exited":
		case "shutdown":
		case "failed":
		case "rejected":
			return "error";
		case "accepted":
		case "created":
		case "starting":
		case "preparing":
		case "pending":
			return "in-progress";
		default:
			return "stopped";
	}
};

const shortId = (id: string) => id.slice(0, 12);

type ContainerChoice = {
	containerId: string;
	name: string;
	state: string;
	detail?: string;
	node?: string;
	error?: string;
};

export const LogsPanel = ({
	appName,
	serverId,
	serviceId,
}: {
	appName: string;
	serverId?: string | null;
	serviceId: string;
}) => {
	const [source, setSource] = useState<Source>("native");
	const [containerId, setContainerId] = useState<string | undefined>();

	const containersQuery = api.docker.getContainersByAppNameMatch.useQuery(
		{ appName, serverId: serverId ?? undefined },
		{ enabled: source === "native" },
	);
	const tasksQuery = api.docker.getServiceContainersByAppName.useQuery(
		{ appName, serverId: serverId ?? undefined },
		{ enabled: source === "swarm" },
	);
	const query = source === "native" ? containersQuery : tasksQuery;

	const choices = useMemo<ContainerChoice[] | undefined>(
		() =>
			source === "native"
				? containersQuery.data?.map((c) => ({
						containerId: c.containerId,
						name: c.name,
						state: c.state,
						detail: c.status,
					}))
				: tasksQuery.data?.map((t) => ({
						containerId: t.containerId,
						name: t.name,
						state: t.state,
						detail: t.currentState,
						node: t.node,
						error: t.error,
					})),
		[source, containersQuery.data, tasksQuery.data],
	);

	useEffect(() => {
		setContainerId((current) => resolveContainerSelection(current, choices));
	}, [choices]);

	const selected = choices?.find((c) => c.containerId === containerId);
	const sourceInfo = SOURCES.find((s) => s.id === source)!;

	return (
		<Container
			header={
				<ContainerHeader
					title="Logs"
					description="Output from the application's containers, streamed live."
					actions={
						<>
							<fieldset className="inline-flex rounded-md border p-0.5">
								<legend className="sr-only">Read logs from</legend>
								{SOURCES.map((option) => (
									<Button
										key={option.id}
										variant="ghost"
										size="sm"
										aria-pressed={source === option.id}
										title={option.description}
										onClick={() => {
											setContainerId(undefined);
											setSource(option.id);
										}}
										className={cn(
											"h-7",
											source === option.id && "bg-muted font-semibold",
										)}
									>
										{option.label}
									</Button>
								))}
							</fieldset>
							<Button
								variant="outline"
								size="icon-sm"
								onClick={() => void query.refetch()}
								disabled={query.isFetching}
								aria-label="Refresh the container list"
							>
								<RotateCw
									className={query.isFetching ? "animate-spin" : undefined}
								/>
							</Button>
						</>
					}
				/>
			}
		>
			<div className="flex flex-col gap-4">
				<div className="grid gap-4 lg:grid-cols-[minmax(0,24rem)_1fr] lg:items-start">
					<div className="flex flex-col gap-1.5">
						<label htmlFor="logs-container" className="text-sm font-semibold">
							{source === "native" ? "Container" : "Task"}
						</label>
						<SearchSelect
							id="logs-container"
							value={containerId ?? ""}
							onChange={setContainerId}
							loading={query.isPending}
							options={(choices ?? []).map((c) => ({
								value: c.containerId,
								label: c.name,
								hint: [c.state, c.node, shortId(c.containerId)]
									.filter(Boolean)
									.join(" · "),
							}))}
							placeholder={
								source === "native" ? "Choose a container" : "Choose a task"
							}
							searchPlaceholder="Find by name"
							emptyText={
								source === "native"
									? "No containers. Deploy the application to start one."
									: "No tasks. The service may not be running in swarm."
							}
						/>
						<p className="text-xs text-muted-foreground">
							{sourceInfo.description}
						</p>
					</div>
					{selected && (
						<KeyValueGrid
							columns={3}
							items={[
								{
									label: "State",
									value: (
										<StatusIndicator type={stateStatus(selected.state)}>
											{selected.state}
										</StatusIndicator>
									),
									hint: selected.detail,
								},
								{
									label: source === "native" ? "Container ID" : "Task ID",
									value: (
										<code className="font-mono text-xs">
											{shortId(selected.containerId)}
										</code>
									),
								},
								...(selected.node
									? [{ label: "Node", value: selected.node }]
									: []),
							]}
						/>
					)}
				</div>

				{selected?.error && (
					<AlertBlock type="error">{selected.error}</AlertBlock>
				)}

				<Suspense>
					<DockerLogs
						serverId={serverId || ""}
						containerId={containerId || "select-a-container"}
						runType={source}
						serviceId={serviceId}
					/>
				</Suspense>
			</div>
		</Container>
	);
};
