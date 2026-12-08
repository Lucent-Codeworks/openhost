import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Grid from "@cloudscape-design/components/grid";
import Header from "@cloudscape-design/components/header";
import Popover from "@cloudscape-design/components/popover";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useNavigate } from "@tanstack/react-router";
import { api } from "~/utils/api";
import { NodeCard } from "./details/details-card";

interface Props {
	serverId?: string;
}

const NodeCount = ({
	label,
	nodes,
	total,
}: {
	label: string;
	nodes: { ID: string; Hostname: string }[];
	total?: number;
}) => (
	<div>
		<Box variant="awsui-key-label">{label}</Box>
		<Box variant="awsui-value-large">
			{total === undefined ? (
				nodes.length
			) : (
				<Popover
					triggerType="text"
					size="small"
					content={
						nodes.length ? (
							<ul>
								{nodes.map((n) => (
									<li key={n.ID}>{n.Hostname}</li>
								))}
							</ul>
						) : (
							"None"
						)
					}
				>
					{nodes.length} / {total}
				</Popover>
			)}
		</Box>
	</div>
);

export default function SwarmMonitorCard({ serverId }: Props) {
	const navigate = useNavigate();
	const { data: nodes, isPending } = api.swarm.getNodes.useQuery({ serverId });

	const activeNodes = nodes?.filter((node) => node.Status === "Ready") ?? [];
	const managerNodes =
		nodes?.filter(
			(node) =>
				node.ManagerStatus === "Leader" || node.ManagerStatus === "Reachable",
		) ?? [];

	return (
		<SpaceBetween size="l">
			<Container
				header={
					<Header
						variant="h2"
						description="Nodes in the Docker Swarm cluster."
						actions={
							!serverId && (
								<Button
									onClick={() =>
										navigate({
											to: "/dashboard/docker",
											search: { tab: "swarm", subtab: "nodes" },
										})
									}
								>
									Manage cluster
								</Button>
							)
						}
					>
						Swarm overview
					</Header>
				}
			>
				{isPending ? (
					<StatusIndicator type="loading">Loading nodes</StatusIndicator>
				) : !nodes ? (
					<Alert type="error">Couldn't load the swarm nodes.</Alert>
				) : (
					<ColumnLayout columns={3} variant="text-grid">
						<NodeCount label="Total nodes" nodes={nodes} />
						<NodeCount
							label="Ready nodes"
							nodes={activeNodes}
							total={nodes.length}
						/>
						<NodeCount
							label="Manager nodes"
							nodes={managerNodes}
							total={nodes.length}
						/>
					</ColumnLayout>
				)}
			</Container>
			{nodes && nodes.length > 0 && (
				<Grid
					gridDefinition={nodes.map(() => ({
						colspan: { default: 12, l: 6 },
					}))}
				>
					{nodes.map((node) => (
						<NodeCard key={node.ID} node={node} serverId={serverId} />
					))}
				</Grid>
			)}
		</SpaceBetween>
	);
}
