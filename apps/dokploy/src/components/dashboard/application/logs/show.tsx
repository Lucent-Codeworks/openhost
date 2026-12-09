import Alert from "@cloudscape-design/components/alert";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { lazy, Suspense, useEffect, useState } from "react";
import { resolveContainerSelection } from "~/components/dashboard/docker/logs/utils";
import { api } from "~/utils/api";

export const DockerLogs = lazy(() =>
	import("~/components/dashboard/docker/logs/docker-logs-id").then((e) => ({
		default: e.DockerLogsId,
	})),
);

export const badgeStateColor = (state: string) => {
	switch (state) {
		case "running":
		case "ready":
			return "green";
		case "exited":
		case "shutdown":
			return "red";
		case "accepted":
		case "created":
			return "blue";
		default:
			return "default";
	}
};

interface Props {
	appName: string;
	serverId?: string;
	serviceId?: string;
	/** Compose services; plain docker-compose has no swarm tasks to choose from. */
	appType?: "stack" | "docker-compose";
}

export const ShowDockerLogs = ({
	appName,
	serverId,
	serviceId,
	appType,
}: Props) => {
	const [containerId, setContainerId] = useState<string | undefined>();
	const [option, setOption] = useState<"swarm" | "native">("native");

	const hasSwarm = appType !== "docker-compose";
	const serviceTasks = api.docker.getServiceContainersByAppName.useQuery(
		{ appName, serverId },
		{ enabled: !!appName && option === "swarm" && !appType },
	);
	const stackTasks = api.docker.getStackContainersByAppName.useQuery(
		{ appName, serverId },
		{
			enabled: !!appName && option === "swarm" && appType === "stack",
			refetchInterval: 5000,
		},
	);
	const { data: services, isPending: servicesLoading } =
		appType === "stack" ? stackTasks : serviceTasks;

	const { data: allContainers, isPending: containersLoading } =
		api.docker.getContainersByAppNameMatch.useQuery(
			{ appName, appType, serverId },
			{
				enabled: !!appName && option === "native",
				refetchInterval: appType ? 5000 : undefined,
			},
		);
	const containers = allContainers?.filter((c) => c.containerId);

	const availableContainers = option === "native" ? containers : services;

	useEffect(() => {
		setContainerId((currentContainerId) =>
			resolveContainerSelection(currentContainerId, availableContainers),
		);
	}, [availableContainers]);

	const isLoading = option === "native" ? containersLoading : servicesLoading;

	const options =
		option === "native"
			? (containers ?? []).map((c) => ({
					value: c.containerId,
					label: c.name,
					description: c.containerId,
					labelTag: c.state,
					tags: c.status ? [c.status] : undefined,
				}))
			: (services ?? []).map((c) => ({
					value: c.containerId,
					label: c.name,
					description: `${c.containerId}@${c.node}`,
					labelTag: c.state,
					tags: c.currentState ? [c.currentState] : undefined,
				}));

	const selectedError =
		option === "swarm"
			? services?.find((c) => c.containerId === containerId)?.error
			: undefined;

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Follow the container's logs in real time."
					counter={isLoading ? undefined : `(${options.length})`}
				>
					Logs
				</Header>
			}
		>
			<SpaceBetween size="l">
				<FormField
					label="Container"
					description="Choose a container to view its logs."
					secondaryControl={
						hasSwarm && (
							<SegmentedControl
								selectedId={option}
								onChange={({ detail }) => {
									setContainerId(undefined);
									setOption(detail.selectedId as "swarm" | "native");
								}}
								label="Container source"
								options={[
									{ id: "native", text: "Native" },
									{ id: "swarm", text: "Swarm" },
								]}
							/>
						)
					}
					stretch
				>
					<Select
						selectedOption={
							options.find((o) => o.value === containerId) ?? null
						}
						onChange={({ detail }) =>
							setContainerId(detail.selectedOption.value)
						}
						options={options}
						statusType={isLoading ? "loading" : "finished"}
						loadingText="Loading containers"
						placeholder="Choose a container"
						empty="No containers found"
						filteringType="auto"
					/>
				</FormField>
				{selectedError && (
					<Alert type="error" header="Container error">
						{selectedError}
					</Alert>
				)}
				<Suspense>
					<DockerLogs
						serverId={serverId || ""}
						containerId={containerId || "select-a-container"}
						runType={option}
						serviceId={serviceId}
					/>
				</Suspense>
			</SpaceBetween>
		</Container>
	);
};
