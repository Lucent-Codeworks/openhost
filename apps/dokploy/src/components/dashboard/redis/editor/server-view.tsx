import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Tabs from "@cloudscape-design/components/tabs";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useMemo, useState } from "react";
import { api } from "~/utils/api";
import { type KeyAction, KeyActionModal } from "./key-actions";
import { formatArg, formatBytes } from "./redis-code";
import { useRedisEditor } from "./redis-context";
import { RunCommandsModal } from "./run-commands-modal";

const uptime = (seconds: number) => {
	const d = Math.floor(seconds / 86_400);
	const h = Math.floor((seconds % 86_400) / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
};

const matches = (q: string, ...values: string[]) =>
	!q || values.some((v) => v.toLowerCase().includes(q.toLowerCase()));

type Command = {
	header: string;
	commands: string;
	confirmLabel: string;
	successMessage: string;
	description?: string;
	danger?: boolean;
};

export const ServerView = () => {
	const { redisId, db, overview, canWrite, refreshOverview } = useRedisEditor();
	const details = api.redisEditor.server.useQuery(
		{ redisId, db },
		{ refetchOnWindowFocus: false, retry: false },
	);
	const [infoFilter, setInfoFilter] = useState("");
	const [configFilter, setConfigFilter] = useState("");
	const [editing, setEditing] = useState<{
		name: string;
		value: string;
	} | null>(null);
	const [command, setCommand] = useState<Command | null>(null);
	const [action, setAction] = useState<KeyAction | null>(null);

	const infoRows = useMemo(
		() =>
			(overview?.sections ?? []).flatMap((s) =>
				s.entries
					.filter(([k, v]) => matches(infoFilter, s.name, k, v))
					.map(([k, v]) => ({ section: s.name, name: k, value: v })),
			),
		[overview, infoFilter],
	);

	const configRows = useMemo(
		() =>
			(details.data?.config ?? [])
				.filter(([k, v]) => matches(configFilter, k, v))
				.map(([name, value]) => ({ name, value })),
		[details.data, configFilter],
	);

	if (!overview) return null;
	const field = (name: string) => {
		for (const s of overview.sections) {
			const hit = s.entries.find(([k]) => k === name);
			if (hit) return hit[1];
		}
		return "";
	};
	const hits = Number(field("keyspace_hits"));
	const misses = Number(field("keyspace_misses"));
	const hitRate =
		hits + misses > 0 ? `${((hits / (hits + misses)) * 100).toFixed(1)}%` : "—";

	const refreshAll = () => Promise.all([refreshOverview(), details.refetch()]);

	return (
		<SpaceBetween size="l">
			<Container
				header={
					<Header
						variant="h2"
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Reload server details"
									loading={details.isFetching}
									onClick={() => void refreshAll()}
								/>
								{canWrite && (
									<Button onClick={() => setAction({ type: "flushdb" })}>
										Empty database {db}
									</Button>
								)}
							</SpaceBetween>
						}
					>
						{overview.server === "valkey" ? "Valkey" : "Redis"}{" "}
						{overview.version}
					</Header>
				}
			>
				<ColumnLayout columns={4} variant="text-grid">
					<KeyValuePairs
						items={[
							{ label: "Mode", value: overview.mode },
							{ label: "Role", value: overview.role || "—" },
							{
								label: "Up for",
								value: uptime(Number(field("uptime_in_seconds"))),
							},
						]}
					/>
					<KeyValuePairs
						items={[
							{ label: "Memory used", value: formatBytes(overview.usedMemory) },
							{
								label: "Memory limit",
								value:
									overview.maxMemory > 0
										? formatBytes(overview.maxMemory)
										: "None",
							},
							{
								label: "Eviction policy",
								value: field("maxmemory_policy") || "—",
							},
						]}
					/>
					<KeyValuePairs
						items={[
							{
								label: "Connected clients",
								value: field("connected_clients") || "—",
							},
							{
								label: "Commands per second",
								value: field("instantaneous_ops_per_sec") || "—",
							},
							{ label: "Cache hit rate", value: hitRate },
						]}
					/>
					<KeyValuePairs
						items={[
							{
								label: "Keys",
								value: overview.keyspace.length
									? overview.keyspace
											.map((k) => `db${k.db}: ${k.keys.toLocaleString()}`)
											.join(", ")
									: "None",
							},
							{
								label: "Saved to disk",
								value:
									field("aof_enabled") === "1"
										? "Append-only file"
										: Number(field("rdb_last_save_time")) > 0
											? `Snapshot, last ${new Date(Number(field("rdb_last_save_time")) * 1000).toLocaleString()}`
											: "—",
							},
							{
								label: "Modules",
								value: overview.modules.join(", ") || "None",
							},
						]}
					/>
				</ColumnLayout>
			</Container>

			{details.error && (
				<Alert type="error" header="Couldn't load the server details">
					{details.error.message}
				</Alert>
			)}

			<Tabs
				tabs={[
					{
						id: "info",
						label: "Info",
						content: (
							<Table
								variant="embedded"
								items={infoRows}
								columnDefinitions={[
									{
										id: "section",
										header: "Section",
										cell: (r) => r.section,
										width: 160,
									},
									{
										id: "name",
										header: "Name",
										cell: (r) => r.name,
										width: 280,
									},
									{
										id: "value",
										header: "Value",
										cell: (r) => (
											<span style={{ wordBreak: "break-all" }}>{r.value}</span>
										),
									},
								]}
								filter={
									<TextFilter
										filteringText={infoFilter}
										filteringPlaceholder="Find a statistic"
										onChange={({ detail }) =>
											setInfoFilter(detail.filteringText)
										}
									/>
								}
								empty="No matching statistics"
							/>
						),
					},
					{
						id: "config",
						label: "Configuration",
						content: (
							<SpaceBetween size="s">
								<Alert type="info">
									Changes apply right away but last only until the database
									restarts. To keep a setting, add it to the service's command
									in openhost.
								</Alert>
								<Table
									variant="embedded"
									loading={details.isLoading}
									items={configRows}
									columnDefinitions={[
										{
											id: "name",
											header: "Setting",
											cell: (r) => r.name,
											width: 320,
										},
										{
											id: "value",
											header: "Value",
											cell: (r) => (
												<span style={{ wordBreak: "break-all" }}>
													{r.value === "" ? (
														<Box color="text-body-secondary">(empty)</Box>
													) : (
														r.value
													)}
												</span>
											),
										},
										...(canWrite
											? [
													{
														id: "edit",
														header: "",
														width: 90,
														cell: (r: { name: string; value: string }) =>
															r.value === "********" ? null : (
																<Button
																	variant="inline-link"
																	onClick={() => setEditing(r)}
																>
																	Change
																</Button>
															),
													},
												]
											: []),
									]}
									filter={
										<TextFilter
											filteringText={configFilter}
											filteringPlaceholder="Find a setting"
											onChange={({ detail }) =>
												setConfigFilter(detail.filteringText)
											}
										/>
									}
									empty="No matching settings"
								/>
							</SpaceBetween>
						),
					},
					{
						id: "slowlog",
						label: "Slow log",
						content: (
							<Table
								variant="embedded"
								loading={details.isLoading}
								items={details.data?.slowlog ?? []}
								header={
									<Header
										variant="h3"
										description={`Commands that took longer than ${details.data?.config.find(([k]) => k === "slowlog-log-slower-than")?.[1] ?? "10000"} µs.`}
										actions={
											canWrite && (
												<Button
													onClick={() =>
														setCommand({
															header: "Clear the slow log",
															commands: "SLOWLOG RESET",
															confirmLabel: "Clear",
															successMessage: "Slow log cleared",
														})
													}
												>
													Clear
												</Button>
											)
										}
									>
										Slowest recent commands
									</Header>
								}
								columnDefinitions={[
									{
										id: "at",
										header: "When",
										cell: (r) => new Date(r.at).toLocaleString(),
										width: 190,
									},
									{
										id: "duration",
										header: "Took",
										cell: (r) =>
											r.durationUs >= 1000
												? `${(r.durationUs / 1000).toFixed(1)} ms`
												: `${r.durationUs} µs`,
										width: 110,
									},
									{
										id: "command",
										header: "Command",
										cell: (r) => (
											<span
												style={{
													fontFamily: "monospace",
													wordBreak: "break-all",
												}}
											>
												{r.command}
											</span>
										),
									},
									{
										id: "client",
										header: "Client",
										cell: (r) => r.client,
										width: 170,
									},
								]}
								empty="No slow commands recorded"
							/>
						),
					},
					{
						id: "clients",
						label: "Clients",
						content: (
							<Table
								variant="embedded"
								loading={details.isLoading}
								items={details.data?.clients ?? []}
								columnDefinitions={[
									{ id: "id", header: "ID", cell: (r) => r.id, width: 80 },
									{
										id: "addr",
										header: "Address",
										cell: (r) => r.addr,
										width: 180,
									},
									{ id: "name", header: "Name", cell: (r) => r.name || "—" },
									{
										id: "user",
										header: "User",
										cell: (r) => r.user || "—",
										width: 100,
									},
									{ id: "db", header: "DB", cell: (r) => r.db, width: 60 },
									{
										id: "age",
										header: "Connected",
										cell: (r) => uptime(Number(r.age)),
										width: 110,
									},
									{
										id: "idle",
										header: "Idle",
										cell: (r) => `${r.idle}s`,
										width: 80,
									},
									{ id: "cmd", header: "Last command", cell: (r) => r.cmd },
									...(canWrite
										? [
												{
													id: "kill",
													header: "",
													width: 110,
													cell: (r: Record<string, string>) =>
														/openhost|redis-cli/.test(r.name ?? "") ||
														r.cmd === "client|list" ? null : (
															<Button
																variant="inline-link"
																onClick={() =>
																	setCommand({
																		header: `Disconnect client ${r.id}`,
																		description: `Closes the connection from ${r.addr}. The application may reconnect on its own.`,
																		commands: `CLIENT KILL ID ${r.id}`,
																		confirmLabel: "Disconnect",
																		successMessage: "Client disconnected",
																	})
																}
															>
																Disconnect
															</Button>
														),
												},
											]
										: []),
								]}
								empty="No clients"
							/>
						),
					},
				]}
			/>

			{editing && (
				<ConfigModal
					name={editing.name}
					value={editing.value}
					onClose={() => {
						setEditing(null);
						void details.refetch();
					}}
				/>
			)}
			{command && (
				<RunCommandsModal
					visible
					onDismiss={() => {
						setCommand(null);
						void details.refetch();
					}}
					header={command.header}
					description={command.description}
					commands={command.commands}
					confirmLabel={command.confirmLabel}
					successMessage={command.successMessage}
					danger={command.danger}
				/>
			)}
			<KeyActionModal action={action} onClose={() => setAction(null)} />
		</SpaceBetween>
	);
};

const ConfigModal = ({
	name,
	value,
	onClose,
}: {
	name: string;
	value: string;
	onClose: () => void;
}) => {
	const [next, setNext] = useState(value);
	return (
		<RunCommandsModal
			visible
			onDismiss={onClose}
			header={`Change ${name}`}
			commands={`CONFIG SET ${name} ${formatArg(next)}`}
			confirmLabel="Apply"
			successMessage={`${name} updated`}
			problem={next === value ? "Enter a new value." : null}
		>
			<FormField label="Value" description="Lasts until the database restarts.">
				<Input
					value={next}
					autoFocus
					onChange={({ detail }) => setNext(detail.value)}
				/>
			</FormField>
		</RunCommandsModal>
	);
};
