import Box from "@cloudscape-design/components/box";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import { type ReactNode, useMemo } from "react";
import { api } from "~/utils/api";
import { MetricChart } from "../../metric-chart";
import {
	MetricControls,
	MetricsError,
	useMetricControls,
} from "../../metric-controls";

interface ContainerMetric {
	timestamp: string;
	CPU: number;
	Memory: {
		percentage: number;
		used: number;
		total: number;
		unit: string;
		usedUnit: string;
		totalUnit: string;
	};
	Network: {
		input: number;
		output: number;
		inputUnit: string;
		outputUnit: string;
	};
	BlockIO: {
		read: number;
		write: number;
		readUnit: string;
		writeUnit: string;
	};
	Container: string;
	ID: string;
	Name: string;
}

interface Props {
	appName: string;
	baseUrl: string;
	token: string;
	/** Rendered beside the heading, e.g. a container picker. */
	actions?: ReactNode;
}

const formatPercent = (value: number) => `${value.toFixed(1)}%`;

export const ContainerPaidMonitoring = ({
	appName,
	baseUrl,
	token,
	actions,
}: Props) => {
	const controls = useMetricControls();
	const { data, isLoading, error } = api.user.getContainerMetrics.useQuery(
		{ url: baseUrl, token, dataPoints: controls.dataPoints, appName },
		{ refetchInterval: controls.refetchInterval, enabled: !!appName },
	);
	// The procedure's inferred output doesn't describe the metrics service's
	// response, which is passed through untyped.
	const history = useMemo(
		() => (data ?? []) as unknown as ContainerMetric[],
		[data],
	);
	const latest = history[history.length - 1];
	const networkUnit = latest?.Network?.inputUnit ?? "";
	const blockUnit = latest?.BlockIO?.readUnit ?? "";

	const header = (
		<Header
			variant="h2"
			description="Resource usage reported by the monitoring agent."
			actions={
				<SpaceBetween direction="horizontal" size="xs">
					{actions}
					<MetricControls controls={controls} />
				</SpaceBetween>
			}
		>
			Monitoring
		</Header>
	);

	if (isLoading) {
		return (
			<SpaceBetween size="l">
				{header}
				<Box textAlign="center" padding="xxl">
					<Spinner size="large" />
				</Box>
			</SpaceBetween>
		);
	}

	if (error) {
		return (
			<SpaceBetween size="l">
				{header}
				<MetricsError error={error} url={baseUrl} subject={appName} />
			</SpaceBetween>
		);
	}

	return (
		<SpaceBetween size="l">
			{header}
			<Container header={<Header variant="h3">Container</Header>}>
				<KeyValuePairs
					columns={4}
					items={[
						{ label: "Name", value: latest?.Name || "-" },
						{ label: "Container ID", value: latest?.ID || "-" },
						{
							label: "Network I/O",
							value: latest
								? `${latest.Network.input} ${latest.Network.inputUnit} / ${latest.Network.output} ${latest.Network.outputUnit}`
								: "-",
						},
						{
							label: "Block I/O",
							value: latest
								? `${latest.BlockIO.read} ${latest.BlockIO.readUnit} / ${latest.BlockIO.write} ${latest.BlockIO.writeUnit}`
								: "-",
						},
					]}
				/>
			</Container>
			<ColumnLayout columns={2}>
				<Container header={<Header variant="h3">CPU</Header>} fitHeight>
					<SpaceBetween size="s">
						<ProgressBar
							value={Math.min(latest?.CPU ?? 0, 100)}
							additionalInfo={`Used: ${formatPercent(latest?.CPU ?? 0)}`}
						/>
						<MetricChart
							ariaLabel="CPU usage"
							points={history}
							time={(p) => p.timestamp}
							series={[{ title: "CPU", value: (p) => p.CPU }]}
							formatValue={formatPercent}
							yDomain={[0, 100]}
						/>
					</SpaceBetween>
				</Container>
				<Container header={<Header variant="h3">Memory</Header>} fitHeight>
					<SpaceBetween size="s">
						<ProgressBar
							value={latest?.Memory?.percentage ?? 0}
							additionalInfo={
								latest
									? `Used: ${latest.Memory.used} ${latest.Memory.usedUnit} / ${latest.Memory.total} ${latest.Memory.totalUnit}`
									: undefined
							}
						/>
						<MetricChart
							ariaLabel="Memory usage"
							points={history}
							time={(p) => p.timestamp}
							series={[{ title: "Memory", value: (p) => p.Memory.percentage }]}
							formatValue={formatPercent}
							yDomain={[0, 100]}
						/>
					</SpaceBetween>
				</Container>
				<Container header={<Header variant="h3">Block I/O</Header>} fitHeight>
					<MetricChart
						ariaLabel="Block I/O"
						points={history}
						time={(p) => p.timestamp}
						series={[
							{ title: "Read", value: (p) => p.BlockIO.read },
							{ title: "Write", value: (p) => p.BlockIO.write },
						]}
						formatValue={(v) => `${v} ${blockUnit}`}
					/>
				</Container>
				<Container header={<Header variant="h3">Network I/O</Header>} fitHeight>
					<MetricChart
						ariaLabel="Network I/O"
						points={history}
						time={(p) => p.timestamp}
						series={[
							{ title: "In", value: (p) => p.Network.input },
							{ title: "Out", value: (p) => p.Network.output },
						]}
						formatValue={(v) => `${v} ${networkUnit}`}
					/>
				</Container>
			</ColumnLayout>
		</SpaceBetween>
	);
};
