import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";

interface Props {
	serverId?: string;
}

const bytesToGb = (bytes: number) => (bytes / 1024 ** 3).toFixed(1);
const nanoCpusToCores = (nanoCpus: number) => (nanoCpus / 1e9).toFixed(2);
const pct = (used: number, total: number) =>
	Math.min(100, Math.round((used / (total || 1)) * 100));

const SINCE_HOURS_OPTIONS = [
	{ label: "Last hour", value: 1 },
	{ label: "Last 6 hours", value: 6 },
	{ label: "Last 24 hours", value: 24 },
	{ label: "Last 7 days", value: 168 },
];

export const ShowHealth = ({ serverId }: Props) => {
	const [sinceHours, setSinceHours] = useState(24);
	const {
		data: health,
		isFetching,
		refetch,
		isFetched,
	} = api.docker.getServerHealth.useQuery(
		{ serverId, sinceHours },
		{ refetchOnMount: false, refetchOnWindowFocus: false },
	);

	const memUsedPct = health
		? pct(health.resources.memUsedBytes, health.resources.memTotalBytes)
		: 0;
	const diskUsedPct = health
		? pct(health.disk.usedBytes, health.disk.totalBytes)
		: 0;
	const inotifyUsedPct = health
		? pct(health.inotify.currentInstances, health.inotify.maxInstances)
		: 0;

	const daemonLogsWindowText = health?.daemonLogsWindow
		? `Logs from ${new Date(health.daemonLogsWindow.fromEpoch * 1000).toLocaleString()} to ${new Date(health.daemonLogsWindow.toEpoch * 1000).toLocaleString()}`
		: null;
	const daemonErrorsText = [
		daemonLogsWindowText,
		health && health.daemonErrors.length > 0
			? health.daemonErrors.join("\n")
			: "(no daemon errors matched in this window)",
	]
		.filter(Boolean)
		.join("\n\n");

	const buildHealthReport = () => {
		if (!health) return "";
		const lines: string[] = [];
		lines.push("# Server health report");
		lines.push(`Generated: ${new Date(health.checkedAt).toLocaleString()}`);
		lines.push(
			`Window: ${SINCE_HOURS_OPTIONS.find((o) => o.value === sinceHours)?.label ?? `${sinceHours}h`}`,
		);
		lines.push("");

		lines.push("## Containers & services");
		lines.push(`Containers: ${health.containers.containerCount}`);
		lines.push(`Swarm services: ${health.containers.serviceCount}`);
		lines.push("");

		lines.push("## Host resources");
		lines.push(
			`Memory: ${bytesToGb(health.resources.memUsedBytes)} / ${bytesToGb(health.resources.memTotalBytes)} GB`,
		);
		lines.push(`CPU cores: ${health.resources.cpuCount}`);
		lines.push("");

		lines.push("## Disk (/)");
		lines.push(
			`${bytesToGb(health.disk.usedBytes)} / ${bytesToGb(health.disk.totalBytes)} GB`,
		);
		lines.push("");

		lines.push("## Inotify");
		lines.push(
			`max_user_instances: ${health.inotify.currentInstances} / ${health.inotify.maxInstances}`,
		);
		lines.push(`max_user_watches: ${health.inotify.maxWatches}`);
		lines.push(`max_queued_events: ${health.inotify.maxQueuedEvents}`);
		lines.push(
			`Persisted in sysctl: ${health.inotify.persisted ? "yes" : "no"}`,
		);
		lines.push("");

		lines.push("## Docker networks");
		lines.push(`Total networks: ${health.dockerNetworks.count}`);
		if (health.dockerNetworks.addressPools) {
			lines.push(
				`default-address-pools: ${JSON.stringify(health.dockerNetworks.addressPools)}`,
			);
		}
		if (health.dockerNetworks.usageError) {
			lines.push(
				`Could not read network IP usage: ${health.dockerNetworks.usageError}`,
			);
		} else if (health.dockerNetworks.usage.length > 0) {
			lines.push("");
			lines.push(
				"| Network | Driver | Subnet | IPs in use | Capacity | Usage |",
			);
			lines.push("|---|---|---|---|---|---|");
			for (const n of health.dockerNetworks.usage) {
				lines.push(
					`| ${n.name} | ${n.driver} | ${n.subnet ?? "auto"} | ${n.containersInUse} | ${n.capacity ?? "—"} | ${n.percentUsed ?? "—"}% |`,
				);
			}
		}
		lines.push("");

		if (health.reservation) {
			lines.push("## Memory/CPU reservation");
			lines.push(
				`Reserved memory: ${bytesToGb(health.reservation.memoryReservedBytes)} GB`,
			);
			lines.push(
				`Reserved CPU: ${nanoCpusToCores(health.reservation.cpuReservedNanoCpus)} cores`,
			);
			lines.push(`Across ${health.reservation.appCount} Application services`);
			if (health.reservation.unsupportedComposeCount > 0) {
				lines.push(
					`${health.reservation.unsupportedComposeCount} Compose service(s) not included (not tracked per-service)`,
				);
			}
			lines.push("");
		}

		lines.push("## Docker daemon errors (raw)");
		lines.push("```");
		lines.push(daemonErrorsText);
		lines.push("```");

		return lines.join("\n");
	};

	const handleDownload = () => {
		const report = buildHealthReport();
		if (!report) return;
		const blob = new Blob([report], { type: "text/markdown" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `server-health-report-${new Date().toISOString().replace(/[:.]/g, "-")}.md`;
		a.click();
		URL.revokeObjectURL(url);
	};

	const windowLabel =
		SINCE_HOURS_OPTIONS.find((o) => o.value === sinceHours)?.label ??
		`${sinceHours}h`;
	const ok = health && !health.error;

	return (
		<SpaceBetween size="l">
			<Container
				header={
					<Header
						variant="h2"
						description="A read-only check over SSH: inotify limits, disk, the Docker network pool and daemon errors. It runs when you open this tab."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Select
									selectedOption={{
										value: String(sinceHours),
										label: windowLabel,
									}}
									onChange={({ detail }) =>
										setSinceHours(Number(detail.selectedOption.value))
									}
									options={SINCE_HOURS_OPTIONS.map((o) => ({
										value: String(o.value),
										label: o.label,
									}))}
									ariaLabel="Time window"
								/>
								<Button
									iconName="refresh"
									loading={isFetching}
									onClick={() => refetch()}
								>
									{isFetched ? "Check again" : "Check server health"}
								</Button>
								{ok && (
									<Button iconName="download" onClick={handleDownload}>
										Download report
									</Button>
								)}
							</SpaceBetween>
						}
					>
						Server diagnostics
					</Header>
				}
			>
				{isFetching && !health ? (
					<StatusIndicator type="loading">
						Checking server health
					</StatusIndicator>
				) : health?.error ? (
					<Alert type="error" header="Couldn't read server health">
						{health.error}
					</Alert>
				) : ok ? (
					<div className={isFetching ? "opacity-50" : undefined}>
						<ColumnLayout columns={3} variant="text-grid" minColumnWidth={220}>
							<div>
								<Box variant="awsui-key-label">Containers and services</Box>
								<Box variant="awsui-value-large">
									{health.containers.containerCount}
								</Box>
								<Box fontSize="body-s" color="text-body-secondary">
									containers · {health.containers.serviceCount} swarm services
								</Box>
							</div>
							<ProgressBar
								label="Memory"
								value={memUsedPct}
								description={`${bytesToGb(health.resources.memUsedBytes)} / ${bytesToGb(health.resources.memTotalBytes)} GB`}
								additionalInfo={`${health.resources.cpuCount} CPU cores`}
							/>
							<ProgressBar
								label="Disk (/)"
								value={diskUsedPct}
								description={`${bytesToGb(health.disk.usedBytes)} / ${bytesToGb(health.disk.totalBytes)} GB`}
							/>
							<ProgressBar
								label="Inotify instances"
								value={inotifyUsedPct}
								description={`${health.inotify.currentInstances} / ${health.inotify.maxInstances.toLocaleString()} · ${health.inotify.persisted ? "persisted in sysctl" : "runtime only"}`}
								additionalInfo={`max_user_watches ${health.inotify.maxWatches.toLocaleString()} · max_queued_events ${health.inotify.maxQueuedEvents.toLocaleString()}`}
							/>
							<div>
								<Box variant="awsui-key-label">Docker networks</Box>
								<Box variant="awsui-value-large">
									{health.dockerNetworks.count}
								</Box>
								<Box fontSize="body-s" color="text-body-secondary">
									The default address pool runs out around 30 networks unless{" "}
									<Box variant="code">default-address-pools</Box> is set in{" "}
									<Box variant="code">/etc/docker/daemon.json</Box>.
									{health.dockerNetworks.addressPools
										? " This server has a custom pool."
										: ""}
								</Box>
							</div>
							{health.reservation && (
								<div>
									<Box variant="awsui-key-label">Memory and CPU reserved</Box>
									<Box>
										{bytesToGb(health.reservation.memoryReservedBytes)} GB ·{" "}
										{nanoCpusToCores(health.reservation.cpuReservedNanoCpus)}{" "}
										CPUs
									</Box>
									<Box fontSize="body-s" color="text-body-secondary">
										Across {health.reservation.appCount} application services.
										{health.reservation.unsupportedComposeCount > 0
											? ` ${health.reservation.unsupportedComposeCount} compose services aren't included; their reservations aren't tracked per service.`
											: ""}
									</Box>
								</div>
							)}
						</ColumnLayout>
					</div>
				) : null}
			</Container>
			{ok &&
				(health.dockerNetworks.usageError ? (
					<Alert type="error" header="Couldn't read network IP usage">
						{health.dockerNetworks.usageError}
					</Alert>
				) : (
					health.dockerNetworks.usage.length > 0 && (
						<Table
							variant="container"
							items={health.dockerNetworks.usage}
							trackBy="name"
							header={
								<Header
									variant="h2"
									description="IPs assigned to containers against each subnet's usable capacity, reserved networks included. A network near 100% stops new containers from starting even when the host has room."
								>
									Network IP usage
								</Header>
							}
							columnDefinitions={[
								{
									id: "name",
									header: "Network",
									isRowHeader: true,
									cell: (n) => n.name,
								},
								{ id: "driver", header: "Driver", cell: (n) => n.driver },
								{
									id: "subnet",
									header: "Subnet",
									cell: (n) => n.subnet ?? "Auto",
								},
								{
									id: "inUse",
									header: "IPs in use",
									cell: (n) =>
										n.capacity !== null
											? `${n.containersInUse} / ${n.capacity}`
											: n.containersInUse,
								},
								{
									id: "usage",
									header: "Usage",
									cell: (n) =>
										n.percentUsed === null ? (
											"-"
										) : (
											<StatusIndicator
												type={
													n.percentUsed >= 90
														? "error"
														: n.percentUsed >= 70
															? "warning"
															: "success"
												}
											>
												{n.percentUsed}%
											</StatusIndicator>
										),
								},
							]}
						/>
					)
				))}
			{ok && (
				<Container
					header={
						<Header variant="h2" description={windowLabel}>
							Docker daemon errors
						</Header>
					}
				>
					<CodeEditor
						value={daemonErrorsText}
						language="shell"
						disabled
						lineWrapping
						wrapperClassName="h-64"
					/>
				</Container>
			)}
		</SpaceBetween>
	);
};
