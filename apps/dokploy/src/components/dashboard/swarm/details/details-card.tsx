import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { api } from "~/utils/api";
import { ShowNodeApplications } from "../applications/show-applications";
import { ShowNodeConfig } from "./show-node-config";

export interface SwarmList {
	ID: string;
	Hostname: string;
	Availability: string;
	EngineVersion: string;
	Status: string;
	ManagerStatus: string;
	TLSStatus: string;
}

interface Props {
	node: SwarmList;
	serverId?: string;
}

export function NodeCard({ node, serverId }: Props) {
	const { data, isPending } = api.swarm.getNodeInfo.useQuery({
		nodeId: node.ID,
		serverId,
	});
	const loading = <StatusIndicator type="loading">Loading</StatusIndicator>;

	return (
		<Container
			header={
				<Header
					variant="h3"
					description={node.ManagerStatus || "Worker"}
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<ShowNodeConfig nodeId={node.ID} serverId={serverId} />
							<ShowNodeApplications serverId={serverId} />
						</SpaceBetween>
					}
				>
					{node.Hostname}
				</Header>
			}
		>
			<KeyValuePairs
				columns={3}
				items={[
					{
						label: "Status",
						value: (
							<StatusIndicator
								type={node.Status === "Ready" ? "success" : "error"}
							>
								{node.Status}
							</StatusIndicator>
						),
					},
					{ label: "Availability", value: node.Availability },
					{ label: "TLS", value: node.TLSStatus },
					{ label: "Engine version", value: node.EngineVersion },
					{
						label: "CPU",
						value: isPending
							? loading
							: `${((data?.Description?.Resources?.NanoCPUs ?? 0) / 1e9).toFixed(2)} cores`,
					},
					{
						label: "Memory",
						value: isPending
							? loading
							: `${((data?.Description?.Resources?.MemoryBytes ?? 0) / 1024 ** 3).toFixed(2)} GB`,
					},
					{
						label: "IP address",
						value: isPending ? loading : (data?.Status?.Addr ?? "-"),
					},
				]}
			/>
		</Container>
	);
}
