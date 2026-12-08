import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import { ContainerActionsMenu } from "~/components/dashboard/docker/container-actions-menu";
import { api, type RouterOutputs } from "~/utils/api";

interface Props {
	appName: string;
	serverId?: string;
	appType: "stack" | "docker-compose";
	serviceId?: string;
}

const stateType = (state: string): StatusIndicatorProps.Type => {
	if (state === "running") return "success";
	if (["exited", "pending", "preparing", "starting", "ready"].includes(state))
		return "stopped";
	return "error";
};

type Row = RouterOutputs["docker"]["getContainersByAppNameMatch"][number] & {
	node?: string;
};

export const ShowComposeContainers = ({
	appName,
	appType,
	serverId,
	serviceId,
}: Props) => {
	const { data, isPending, isFetching, refetch } =
		api.docker.getContainersByAppNameMatch.useQuery(
			{ appName, appType, serverId },
			{ enabled: !!appName },
		);

	return (
		<Table
			variant="container"
			loading={isPending}
			loadingText="Loading containers"
			items={(data ?? []) as Row[]}
			trackBy="name"
			header={
				<Header
					variant="h2"
					counter={data ? `(${data.length})` : undefined}
					description="Inspect each container in this compose service and run basic lifecycle actions."
					actions={
						<Button
							iconName="refresh"
							ariaLabel="Refresh containers"
							loading={isFetching && !isPending}
							onClick={() => refetch()}
						/>
					}
				>
					Containers
				</Header>
			}
			empty={
				<Box textAlign="center" color="inherit">
					No containers. Deploy the compose service to see them here.
				</Box>
			}
			columnDefinitions={
				[
					{
						id: "name",
						header: "Name",
						isRowHeader: true,
						cell: (c) => c.name,
					},
					{
						id: "state",
						header: "State",
						cell: (c) => (
							<StatusIndicator type={stateType(c.state)}>
								{c.state}
							</StatusIndicator>
						),
					},
					{ id: "status", header: "Status", cell: (c) => c.status },
					...(appType === "stack"
						? [
								{
									id: "node",
									header: "Node",
									cell: (c: Row) => c.node || "-",
								},
							]
						: []),
					{
						id: "containerId",
						header: "Container ID",
						cell: (c) =>
							c.containerId ? <Box variant="code">{c.containerId}</Box> : "-",
					},
					{
						id: "actions",
						header: <span className="sr-only">Actions</span>,
						cell: (c) => (
							<ContainerActionsMenu
								container={c}
								serverId={serverId}
								serviceId={serviceId}
								onActionComplete={() => refetch()}
							/>
						),
					},
				] as TableProps.ColumnDefinition<Row>[]
			}
		/>
	);
};
