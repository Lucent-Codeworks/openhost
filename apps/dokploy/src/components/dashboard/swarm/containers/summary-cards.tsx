import Box from "@cloudscape-design/components/box";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import StatusIndicator from "@cloudscape-design/components/status-indicator";

interface SummaryCardsProps {
	nodeCount: number;
	downNodeCount: number;
	serviceCount: number;
	unscheduledCount: number;
	runningContainerCount: number;
}

const Stat = ({
	label,
	value,
	note,
}: {
	label: string;
	value: number;
	note?: React.ReactNode;
}) => (
	<div>
		<Box variant="awsui-key-label">{label}</Box>
		<Box variant="awsui-value-large">{value}</Box>
		{note}
	</div>
);

export const SummaryCards = ({
	nodeCount,
	downNodeCount,
	serviceCount,
	unscheduledCount,
	runningContainerCount,
}: SummaryCardsProps) => (
	<Container>
		<ColumnLayout columns={3} variant="text-grid">
			<Stat
				label="Swarm nodes"
				value={nodeCount}
				note={
					downNodeCount > 0 && (
						<StatusIndicator type="error">
							{downNodeCount} down or drained
						</StatusIndicator>
					)
				}
			/>
			<Stat
				label="Services"
				value={serviceCount}
				note={
					unscheduledCount > 0 && (
						<Box variant="small" color="text-status-inactive">
							{unscheduledCount} with no running tasks
						</Box>
					)
				}
			/>
			<Stat label="Running containers" value={runningContainerCount} />
		</ColumnLayout>
	</Container>
);
