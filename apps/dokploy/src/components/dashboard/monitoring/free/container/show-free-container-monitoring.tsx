import Box from "@cloudscape-design/components/box";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { formatMb, toMb } from "@dokploy/server/monitoring/units";
import type { ReactNode } from "react";
import { MetricChart } from "../../metric-chart";
import { DockerDiskUsageChart } from "./docker-disk-usage-chart";
import { useContainerStats } from "./use-container-stats";

interface Props {
	appName: string;
	appType?: "application" | "stack" | "docker-compose";
	serviceId?: string;
	/** Rendered beside the heading, e.g. a container picker. */
	actions?: ReactNode;
}
export interface DockerStats {
	cpu: {
		value: string;
		time: string;
	};
	memory: {
		value: {
			used: number;
			total: number;
		};
		time: string;
	};
	block: {
		value: {
			readMb: number;
			writeMb: number;
		};
		time: string;
	};
	network: {
		value: {
			inputMb: number;
			outputMb: number;
		};
		time: string;
	};
	disk: {
		value: {
			diskTotal: number;
			diskUsage: number;
			diskUsedPercentage: number;
			diskFree: number;
		};

		time: string;
	};
}

export type DockerStatsJSON = {
	cpu: DockerStats["cpu"][];
	memory: DockerStats["memory"][];
	block: DockerStats["block"][];
	network: DockerStats["network"][];
	disk: DockerStats["disk"][];
};

export const convertMemoryToBytes = (
	memoryString: string | undefined,
): number => {
	if (!memoryString || typeof memoryString !== "string") {
		return 0;
	}

	const value = Number.parseFloat(memoryString) || 0;
	const unit = memoryString.replace(/[0-9.]/g, "").trim();

	switch (unit) {
		case "KiB":
			return value * 1024;
		case "MiB":
			return value * 1024 * 1024;
		case "GiB":
			return value * 1024 * 1024 * 1024;
		case "TiB":
			return value * 1024 * 1024 * 1024 * 1024;
		default:
			return value;
	}
};

const percent = (value: unknown) =>
	Number.parseFloat(String(value ?? "0").replace("%", "")) || 0;

const gb = (value: unknown) =>
	convertMemoryToBytes(String(value ?? "")) / 1024 ** 3;

const formatGb = (value: number) => `${value.toFixed(2)} GB`;
const formatPercent = (value: number) => `${value.toFixed(1)}%`;

const MetricPanel = ({
	title,
	summary,
	children,
}: {
	title: string;
	summary?: ReactNode;
	children: ReactNode;
}) => (
	<Container header={<Header variant="h3">{title}</Header>} fitHeight>
		<SpaceBetween size="s">
			{summary}
			{children}
		</SpaceBetween>
	</Container>
);

export const ContainerFreeMonitoring = ({
	appName,
	appType = "application",
	serviceId,
	actions,
}: Props) => {
	const { current, series } = useContainerStats({
		appName,
		appType,
		serviceId,
	});
	const isServer = appName === "dokploy";
	const memoryUsed = gb(current.memory.value.used);
	const memoryLimit = gb(current.memory.value.total);
	const cpu = percent(current.cpu.value);

	return (
		<SpaceBetween size="l">
			<Header
				variant="h2"
				actions={actions}
				description={
					isServer
						? "Live resource usage of this server."
						: "Live resource usage of this service's containers."
				}
			>
				Monitoring
			</Header>
			<ColumnLayout columns={2}>
				<MetricPanel
					title="CPU"
					summary={
						<ProgressBar
							value={Math.min(cpu, 100)}
							additionalInfo={`Used: ${formatPercent(cpu)}`}
						/>
					}
				>
					<MetricChart
						ariaLabel="CPU usage"
						points={series.cpu}
						time={(p) => p.time}
						series={[{ title: "CPU", value: (p) => percent(p.value) }]}
						formatValue={formatPercent}
						yDomain={[0, 100]}
					/>
				</MetricPanel>
				<MetricPanel
					title="Memory"
					summary={
						<ProgressBar
							value={memoryLimit ? (memoryUsed / memoryLimit) * 100 : 0}
							additionalInfo={`Used: ${current.memory.value.used} / Limit: ${current.memory.value.total}`}
						/>
					}
				>
					<MetricChart
						ariaLabel="Memory usage"
						points={series.memory}
						time={(p) => p.time}
						series={[{ title: "Memory", value: (p) => gb(p.value.used) }]}
						formatValue={formatGb}
						yDomain={memoryLimit ? [0, memoryLimit] : undefined}
					/>
				</MetricPanel>
				{isServer && (
					<MetricPanel
						title="Disk space"
						summary={
							<ProgressBar
								value={current.disk.value.diskUsedPercentage}
								additionalInfo={`Used: ${current.disk.value.diskUsage} GB / ${current.disk.value.diskTotal} GB`}
							/>
						}
					>
						<MetricChart
							ariaLabel="Disk space used"
							points={series.disk}
							time={(p) => p.time}
							series={[{ title: "Used", value: (p) => +p.value.diskUsage }]}
							formatValue={formatGb}
							yDomain={
								current.disk.value.diskTotal
									? [0, +current.disk.value.diskTotal]
									: undefined
							}
						/>
					</MetricPanel>
				)}
				{isServer && (
					<MetricPanel title="Docker disk usage">
						<DockerDiskUsageChart />
					</MetricPanel>
				)}
				<MetricPanel
					title="Block I/O"
					summary={
						<Box color="text-body-secondary">
							Read: {formatMb(current.block.value.readMb)} / Write:{" "}
							{formatMb(current.block.value.writeMb)}
						</Box>
					}
				>
					<MetricChart
						ariaLabel="Block I/O"
						points={series.block}
						time={(p) => p.time}
						series={[
							{ title: "Read", value: (p) => toMb(p.value.readMb) },
							{ title: "Write", value: (p) => toMb(p.value.writeMb) },
						]}
						formatValue={formatMb}
					/>
				</MetricPanel>
				<MetricPanel
					title="Network I/O"
					summary={
						<Box color="text-body-secondary">
							In: {formatMb(current.network.value.inputMb)} / Out:{" "}
							{formatMb(current.network.value.outputMb)}
						</Box>
					}
				>
					<MetricChart
						ariaLabel="Network I/O"
						points={series.network}
						time={(p) => p.time}
						series={[
							{ title: "In", value: (p) => toMb(p.value.inputMb) },
							{ title: "Out", value: (p) => toMb(p.value.outputMb) },
						]}
						formatValue={formatMb}
					/>
				</MetricPanel>
			</ColumnLayout>
		</SpaceBetween>
	);
};
