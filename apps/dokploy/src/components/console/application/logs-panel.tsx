import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { resolveContainerSelection } from "~/components/dashboard/docker/logs/utils";
import { api } from "~/utils/api";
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

	const options = (choices ?? []).map((c) => ({
		value: c.containerId,
		label: c.name,
		description: c.detail,
		tags: [c.node, shortId(c.containerId)].filter((t): t is string => !!t),
	}));

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Output from the application's containers, streamed live."
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<SegmentedControl
								label="Read logs from"
								selectedId={source}
								onChange={({ detail }) => {
									setContainerId(undefined);
									setSource(detail.selectedId as Source);
								}}
								options={SOURCES.map((option) => ({
									id: option.id,
									text: option.label,
									iconAlt: option.description,
								}))}
							/>
							<Button
								iconName="refresh"
								ariaLabel="Refresh the container list"
								loading={query.isFetching}
								onClick={() => void query.refetch()}
							/>
						</SpaceBetween>
					}
				>
					Logs
				</Header>
			}
		>
			<SpaceBetween size="m">
				<FormField
					label={source === "native" ? "Container" : "Task"}
					description={SOURCES.find((o) => o.id === source)?.description}
					secondaryControl={
						selected && (
							<StatusIndicator type={stateStatus(selected.state)}>
								{selected.state}
							</StatusIndicator>
						)
					}
				>
					<Select
						selectedOption={
							options.find((o) => o.value === containerId) ?? null
						}
						onChange={({ detail }) =>
							setContainerId(detail.selectedOption.value)
						}
						options={options}
						filteringType="auto"
						filteringPlaceholder="Find by name"
						statusType={query.isPending ? "loading" : "finished"}
						loadingText="Loading containers"
						placeholder={
							source === "native" ? "Choose a container" : "Choose a task"
						}
						empty={
							source === "native"
								? "No containers. Deploy the application to start one."
								: "No tasks. The service may not be running in swarm."
						}
					/>
				</FormField>
				{selected?.error && (
					<Alert type="error" header="The task failed">
						{selected.error}
					</Alert>
				)}
				<Suspense>
					<DockerLogs
						serverId={serverId || ""}
						containerId={containerId || "select-a-container"}
						runType={source}
						serviceId={serviceId}
					/>
				</Suspense>
			</SpaceBetween>
		</Container>
	);
};
