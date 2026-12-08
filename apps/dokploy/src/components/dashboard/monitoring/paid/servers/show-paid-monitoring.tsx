import Box from "@cloudscape-design/components/box";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import { useMemo } from "react";
import { api } from "~/utils/api";
import { MetricChart } from "../../metric-chart";
import {
	MetricControls,
	MetricsError,
	useMetricControls,
} from "../../metric-controls";

interface SystemMetrics {
	cpu: string;
	cpuModel: string;
	cpuCores: number;
	cpuPhysicalCores: number;
	cpuSpeed: number;
	os: string;
	distro: string;
	kernel: string;
	arch: string;
	memUsed: string;
	memUsedGB: string;
	memTotal: string;
	uptime: number;
	diskUsed: string;
	totalDisk: string;
	networkIn: string;
	networkOut: string;
	timestamp: string;
}

interface Props {
	BASE_URL?: string;
	token?: string;
}

const num = (value: string | number | undefined) =>
	Number.parseFloat(String(value ?? "0")) || 0;

const formatUptime = (seconds: number): string => {
	const days = Math.floor(seconds / (24 * 60 * 60));
	const hours = Math.floor((seconds % (24 * 60 * 60)) / (60 * 60));
	const minutes = Math.floor((seconds % (60 * 60)) / 60);
	return `${days}d ${hours}h ${minutes}m`;
};

const formatPercent = (value: number) => `${value.toFixed(1)}%`;
const formatGb = (value: number) => `${(value / 1024).toFixed(2)} GB`;

export const ShowPaidMonitoring = ({
	BASE_URL = process.env.NEXT_PUBLIC_METRICS_URL ||
		"http://localhost:3001/metrics",
	token = process.env.NEXT_PUBLIC_METRICS_TOKEN || "my-token",
}: Props) => {
	const controls = useMetricControls();
	const { data, isLoading, error } = api.server.getServerMetrics.useQuery(
		{ url: BASE_URL, token, dataPoints: controls.dataPoints },
		{ refetchInterval: controls.refetchInterval },
	);
	const history = useMemo(() => (data ?? []) as SystemMetrics[], [data]);
	const latest = history[history.length - 1];

	const header = (
		<Header
			variant="h2"
			description="Resource usage reported by the monitoring agent."
			actions={<MetricControls controls={controls} />}
		>
			System monitoring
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
				<MetricsError error={error} url={BASE_URL} />
			</SpaceBetween>
		);
	}

	const diskUsed = num(latest?.diskUsed);
	const diskTotal = num(latest?.totalDisk);

	return (
		<SpaceBetween size="l">
			{header}
			<Container header={<Header variant="h3">System</Header>}>
				<KeyValuePairs
					columns={4}
					items={[
						{ label: "Uptime", value: formatUptime(latest?.uptime ?? 0) },
						{
							label: "CPU",
							value: latest?.cpuModel || "-",
							info: latest
								? `${latest.cpuPhysicalCores} cores (${latest.cpuCores} threads) @ ${latest.cpuSpeed} GHz`
								: undefined,
						},
						{
							label: "Operating system",
							value: latest?.distro || "-",
						},
						{
							label: "Kernel",
							value: latest ? `${latest.kernel} (${latest.arch})` : "-",
						},
					]}
				/>
			</Container>
			<ColumnLayout columns={2}>
				<Container header={<Header variant="h3">CPU</Header>} fitHeight>
					<SpaceBetween size="s">
						<ProgressBar
							value={Math.min(num(latest?.cpu), 100)}
							additionalInfo={`Used: ${formatPercent(num(latest?.cpu))}`}
						/>
						<MetricChart
							ariaLabel="CPU usage"
							points={history}
							time={(p) => p.timestamp}
							series={[{ title: "CPU", value: (p) => num(p.cpu) }]}
							formatValue={formatPercent}
							yDomain={[0, 100]}
						/>
					</SpaceBetween>
				</Container>
				<Container header={<Header variant="h3">Memory</Header>} fitHeight>
					<SpaceBetween size="s">
						<ProgressBar
							value={num(latest?.memUsed)}
							additionalInfo={`Used: ${num(latest?.memUsedGB)} GB / ${num(latest?.memTotal)} GB`}
						/>
						<MetricChart
							ariaLabel="Memory usage"
							points={history}
							time={(p) => p.timestamp}
							series={[{ title: "Memory", value: (p) => num(p.memUsed) }]}
							formatValue={formatPercent}
							yDomain={[0, 100]}
						/>
					</SpaceBetween>
				</Container>
				<Container header={<Header variant="h3">Disk</Header>} fitHeight>
					<ProgressBar
						value={diskUsed}
						additionalInfo={`Used: ${((diskTotal * diskUsed) / 100).toFixed(1)} GB / ${diskTotal.toFixed(1)} GB`}
					/>
				</Container>
				<Container header={<Header variant="h3">Network</Header>} fitHeight>
					<MetricChart
						ariaLabel="Network traffic"
						points={history}
						time={(p) => p.timestamp}
						series={[
							{ title: "In", value: (p) => num(p.networkIn) },
							{ title: "Out", value: (p) => num(p.networkOut) },
						]}
						formatValue={formatGb}
					/>
				</Container>
			</ColumnLayout>
		</SpaceBetween>
	);
};
