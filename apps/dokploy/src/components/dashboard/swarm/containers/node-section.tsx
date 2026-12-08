import Box from "@cloudscape-design/components/box";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import Popover from "@cloudscape-design/components/popover";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import type { ContainerInfo, ContainerStat, NodeGroup } from "./types";
import { formatCpu, formatIOValue, formatMemUsage } from "./utils";

interface NodeSectionProps {
	group: NodeGroup;
	isExpanded: boolean;
	onToggleNode: (nodeName: string) => void;
	findStatsForContainer: (taskName: string) => ContainerStat | undefined;
}

const State = ({ container }: { container: ContainerInfo }) => {
	if (container.Error?.trim())
		return (
			<Popover header="Error" content={container.Error} size="medium">
				<StatusIndicator type="error">{container.CurrentState}</StatusIndicator>
			</Popover>
		);
	return (
		<StatusIndicator
			type={
				container.CurrentState.startsWith("Running") ? "success" : "stopped"
			}
		>
			{container.CurrentState}
		</StatusIndicator>
	);
};

export const NodeSection = ({
	group,
	isExpanded,
	onToggleNode,
	findStatsForContainer,
}: NodeSectionProps) => {
	const total = group.containers.length;
	const running = group.containers.filter((c) =>
		c.CurrentState.startsWith("Running"),
	).length;
	const node = group.nodeStatus;
	const nodeDown =
		node && (node.Status !== "Ready" || node.Availability !== "Active");

	const status = nodeDown ? (
		<StatusIndicator type="error">
			{node.Status} / {node.Availability}
		</StatusIndicator>
	) : running === total ? (
		<StatusIndicator type="success">All running</StatusIndicator>
	) : (
		<StatusIndicator type="warning">
			{running}/{total} running
		</StatusIndicator>
	);

	const rows = group.containers.map((container) => ({
		container,
		stat: findStatsForContainer(container.Name),
	}));
	const metric = (fn: (s: ContainerStat) => string) => (r: (typeof rows)[0]) =>
		r.stat ? fn(r.stat) : "-";

	return (
		<ExpandableSection
			variant="container"
			expanded={isExpanded}
			onChange={() => onToggleNode(group.nodeName)}
			headerText={group.nodeName}
			headerCounter={`(${total})`}
			headerDescription={node?.ManagerStatus || "Worker"}
			headerActions={status}
		>
			<Table
				variant="embedded"
				items={rows}
				trackBy={(r) => r.container.ID}
				wrapLines
				empty={<Box textAlign="center">No containers.</Box>}
				columnDefinitions={[
					{
						id: "name",
						header: "Container",
						isRowHeader: true,
						cell: (r) => (
							<>
								<div>{r.container.Name}</div>
								<Box variant="small" color="text-body-secondary">
									{r.container.Image}
								</Box>
							</>
						),
					},
					{
						id: "state",
						header: "State",
						cell: (r) => <State container={r.container} />,
					},
					{
						id: "cpu",
						header: "CPU",
						cell: metric((s) => formatCpu(s.CPUPerc)),
					},
					{
						id: "memory",
						header: "Memory",
						cell: metric((s) => formatMemUsage(s.MemUsage)),
					},
					{
						id: "block",
						header: "Block I/O",
						cell: metric((s) => formatIOValue(s.BlockIO)),
					},
					{
						id: "network",
						header: "Network I/O",
						cell: metric((s) => formatIOValue(s.NetIO)),
					},
				]}
			/>
		</ExpandableSection>
	);
};
