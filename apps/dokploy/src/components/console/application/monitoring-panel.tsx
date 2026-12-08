import { formatMb, toMb } from "@dokploy/server/monitoring/units";
import { format } from "date-fns";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { convertMemoryToBytes } from "~/components/dashboard/monitoring/free/container/show-free-container-monitoring";
import {
	type StatsConnection,
	useContainerStats,
} from "~/components/dashboard/monitoring/free/container/use-container-stats";
import { ContainerPaidMonitoring } from "~/components/dashboard/monitoring/paid/container/show-paid-container-monitoring";
import { Button } from "~/components/ui/button";
import {
	type ChartConfig,
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "~/components/ui/chart";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import { cn } from "~/lib/utils";
import { api, type RouterOutputs } from "~/utils/api";
import { Container, ContainerHeader } from "../container";
import { KeyValueGrid } from "../key-value-grid";
import { StatusIndicator, type StatusType } from "../status-indicator";

type Application = RouterOutputs["application"]["one"];

// Slots 1 and 2 of the dataviz reference palette, validated against the
// console's card surfaces (#ffffff light, #181c22 dark). Orange is under 3:1
// on white, so every widget names its series and current values in text.
const SERIES = [
	{ light: "#257de0", dark: "#338ced" },
	{ light: "#f47230", dark: "#e76624" },
] as const;

const CONNECTION: Record<StatsConnection, { type: StatusType; label: string }> =
	{
		connecting: { type: "in-progress", label: "Connecting" },
		live: { type: "success", label: "Live" },
		closed: { type: "stopped", label: "Disconnected" },
	};

const TABLE_ROWS = 20;

const bytesToGb = (value: unknown) =>
	convertMemoryToBytes(String(value ?? "")) / 1024 ** 3;

const percent = (value: unknown) =>
	Number.parseFloat(String(value ?? "0").replace("%", "")) || 0;

const timeLabel = (time: string, pattern: string) => {
	const date = new Date(time);
	return Number.isNaN(date.getTime()) ? "" : format(date, pattern);
};

type Sample = { time: string } & Record<string, number | string>;

type SeriesSpec = { key: string; label: string };

const MetricWidget = ({
	title,
	description,
	data,
	series,
	formatValue,
	domain,
}: {
	title: string;
	description: string;
	data: Sample[];
	series: SeriesSpec[];
	formatValue: (value: number) => string;
	domain?: [number, number];
}) => {
	const config = Object.fromEntries(
		series.map((s, i) => [s.key, { label: s.label, theme: SERIES[i]! }]),
	) satisfies ChartConfig;
	const latest = data[data.length - 1];

	return (
		<Container
			header={
				<div>
					<h3 className="font-bold">{title}</h3>
					<p className="text-xs text-muted-foreground">{description}</p>
				</div>
			}
		>
			<dl className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
				{series.map((s) => (
					<div key={s.key} className="flex items-center gap-1.5">
						<span
							aria-hidden
							className="h-0.5 w-3 rounded-full"
							style={{ backgroundColor: `var(--color-${s.key})` }}
						/>
						<dt className="text-muted-foreground">{s.label}</dt>
						<dd className="font-semibold tabular-nums">
							{latest ? formatValue(Number(latest[s.key])) : "-"}
						</dd>
					</div>
				))}
			</dl>
			<ChartContainer config={config} className="h-44 w-full">
				<LineChart
					data={data}
					margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
				>
					<CartesianGrid vertical={false} strokeDasharray="2 4" />
					<XAxis
						dataKey="time"
						tickFormatter={(time) => timeLabel(time, "HH:mm")}
						tickLine={false}
						axisLine={false}
						minTickGap={48}
					/>
					<YAxis
						tickFormatter={formatValue}
						domain={domain ?? [0, "auto"]}
						tickLine={false}
						axisLine={false}
						width={64}
					/>
					<ChartTooltip
						cursor={{ strokeDasharray: "3 3" }}
						content={
							<ChartTooltipContent
								labelFormatter={(_, payload) =>
									timeLabel(payload?.[0]?.payload?.time, "PPpp")
								}
								formatter={(value, name) => (
									<div className="flex w-full justify-between gap-4">
										<span className="text-muted-foreground">
											{config[name as string]?.label}
										</span>
										<span className="font-mono tabular-nums">
											{formatValue(Number(value))}
										</span>
									</div>
								)}
							/>
						}
					/>
					{series.map((s) => (
						<Line
							key={s.key}
							dataKey={s.key}
							type="monotone"
							stroke={`var(--color-${s.key})`}
							strokeWidth={2}
							dot={false}
							activeDot={{ r: 4 }}
							isAnimationActive={false}
						/>
					))}
				</LineChart>
			</ChartContainer>
		</Container>
	);
};

const FreeMonitoring = ({ application }: { application: Application }) => {
	const { current, series, connection } = useContainerStats({
		appName: application.appName,
		serviceId: application.applicationId,
	});
	const [view, setView] = useState<"charts" | "table">("charts");

	const memoryLimitGb = bytesToGb(current.memory.value.total);
	const memoryUsedGb = bytesToGb(current.memory.value.used);
	const status = CONNECTION[connection];

	const cpu = series.cpu.map((s) => ({ time: s.time, cpu: percent(s.value) }));
	const memory = series.memory.map((s) => ({
		time: s.time,
		used: bytesToGb(s.value.used),
	}));
	const block = series.block.map((s) => ({
		time: s.time,
		read: toMb(s.value.readMb),
		write: toMb(s.value.writeMb),
	}));
	const network = series.network.map((s) => ({
		time: s.time,
		in: toMb(s.value.inputMb),
		out: toMb(s.value.outputMb),
	}));

	const gb = (value: number) => `${value.toFixed(2)} GB`;
	const pct = (value: number) => `${Math.round(value)}%`;

	const rows = cpu
		.map((sample, i) => ({
			time: sample.time,
			cpu: sample.cpu,
			memory: memory[i]?.used,
			read: block[i]?.read,
			write: block[i]?.write,
			in: network[i]?.in,
			out: network[i]?.out,
		}))
		.slice(-TABLE_ROWS)
		.reverse();

	return (
		<div className="flex flex-col gap-4">
			<Container
				header={
					<ContainerHeader
						title="Container metrics"
						description="Read from Docker stats for this application's containers, refreshed live while this tab is open."
						actions={
							<>
								<StatusIndicator type={status.type}>
									{status.label}
								</StatusIndicator>
								<fieldset className="inline-flex rounded-md border p-0.5">
									<legend className="sr-only">Display as</legend>
									{(["charts", "table"] as const).map((option) => (
										<Button
											key={option}
											variant="ghost"
											size="sm"
											aria-pressed={view === option}
											onClick={() => setView(option)}
											className={cn(
												"h-7 capitalize",
												view === option && "bg-muted font-semibold",
											)}
										>
											{option}
										</Button>
									))}
								</fieldset>
							</>
						}
					/>
				}
			>
				<KeyValueGrid
					columns={4}
					items={[
						{
							label: "CPU",
							value: String(current.cpu.value ?? "0%"),
							hint: "Of one core; can pass 100% on several.",
						},
						{
							label: "Memory",
							value: `${gb(memoryUsedGb)} of ${gb(memoryLimitGb)}`,
							hint:
								memoryLimitGb > 0
									? `${pct((memoryUsedGb / memoryLimitGb) * 100)} of the limit`
									: undefined,
						},
						{
							label: "Disk reads / writes",
							value: `${formatMb(current.block.value.readMb)} / ${formatMb(current.block.value.writeMb)}`,
							hint: "Totals since the container started.",
						},
						{
							label: "Network in / out",
							value: `${formatMb(current.network.value.inputMb)} / ${formatMb(current.network.value.outputMb)}`,
							hint: "Totals since the container started.",
						},
					]}
				/>
			</Container>

			{view === "charts" ? (
				<div className="grid gap-4 lg:grid-cols-2">
					<MetricWidget
						title="CPU utilization"
						description="Percent of one core"
						data={cpu}
						series={[{ key: "cpu", label: "CPU" }]}
						formatValue={pct}
					/>
					<MetricWidget
						title="Memory used"
						description={
							memoryLimitGb > 0
								? `Gigabytes, up to the ${gb(memoryLimitGb)} limit`
								: "Gigabytes"
						}
						data={memory}
						series={[{ key: "used", label: "Used" }]}
						formatValue={gb}
						domain={memoryLimitGb > 0 ? [0, memoryLimitGb] : undefined}
					/>
					<MetricWidget
						title="Disk I/O"
						description="Total read and written since the container started"
						data={block}
						series={[
							{ key: "read", label: "Read" },
							{ key: "write", label: "Write" },
						]}
						formatValue={formatMb}
					/>
					<MetricWidget
						title="Network I/O"
						description="Total received and sent since the container started"
						data={network}
						series={[
							{ key: "in", label: "In" },
							{ key: "out", label: "Out" },
						]}
						formatValue={formatMb}
					/>
				</div>
			) : (
				<Container
					disableContentPadding
					header={
						<ContainerHeader
							title="Recent samples"
							description={`The latest ${TABLE_ROWS}, newest first.`}
						/>
					}
				>
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Time</TableHead>
								<TableHead className="text-right">CPU</TableHead>
								<TableHead className="text-right">Memory</TableHead>
								<TableHead className="text-right">Disk read</TableHead>
								<TableHead className="text-right">Disk write</TableHead>
								<TableHead className="text-right">Network in</TableHead>
								<TableHead className="text-right">Network out</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody className="tabular-nums">
							{rows.length === 0 ? (
								<TableRow>
									<TableCell
										colSpan={7}
										className="py-6 text-center text-muted-foreground"
									>
										No samples yet.
									</TableCell>
								</TableRow>
							) : (
								rows.map((row) => (
									<TableRow key={row.time}>
										<TableCell>{timeLabel(row.time, "HH:mm:ss")}</TableCell>
										<TableCell className="text-right">{pct(row.cpu)}</TableCell>
										<TableCell className="text-right">
											{row.memory === undefined ? "-" : gb(row.memory)}
										</TableCell>
										<TableCell className="text-right">
											{row.read === undefined ? "-" : formatMb(row.read)}
										</TableCell>
										<TableCell className="text-right">
											{row.write === undefined ? "-" : formatMb(row.write)}
										</TableCell>
										<TableCell className="text-right">
											{row.in === undefined ? "-" : formatMb(row.in)}
										</TableCell>
										<TableCell className="text-right">
											{row.out === undefined ? "-" : formatMb(row.out)}
										</TableCell>
									</TableRow>
								))
							)}
						</TableBody>
					</Table>
				</Container>
			)}
		</div>
	);
};

export const MonitoringPanel = ({
	application,
}: {
	application: Application;
}) => {
	const { data: isCloud } = api.settings.isCloud.useQuery();

	// Cloud servers report through their own metrics agent instead of the
	// dashboard's Docker stats feed.
	if (application.serverId && isCloud) {
		const { server } = application;
		return (
			<ContainerPaidMonitoring
				appName={application.appName}
				baseUrl={`http://${server?.ipAddress}:${server?.metricsConfig?.server?.port}`}
				token={server?.metricsConfig?.server?.token || ""}
			/>
		);
	}
	return <FreeMonitoring application={application} />;
};
