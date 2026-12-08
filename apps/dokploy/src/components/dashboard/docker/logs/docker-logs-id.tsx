import Alert from "@cloudscape-design/components/alert";
import Autosuggest from "@cloudscape-design/components/autosuggest";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Multiselect from "@cloudscape-design/components/multiselect";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import TextFilter from "@cloudscape-design/components/text-filter";
import Toggle from "@cloudscape-design/components/toggle";
import React, { useEffect, useRef } from "react";
import { api } from "~/utils/api";
import { AnalyzeLogs } from "./analyze-logs";
import { getLogType, type LogLine, parseLogs } from "./utils";
import { VirtualLogList } from "./virtual-log-list";

export type TimeFilter = "all" | "1h" | "6h" | "24h" | "168h" | "720h";

const TIME_RANGES: { label: string; value: TimeFilter }[] = [
	{ label: "All time", value: "all" },
	{ label: "Last hour", value: "1h" },
	{ label: "Last 6 hours", value: "6h" },
	{ label: "Last 24 hours", value: "24h" },
	{ label: "Last 7 days", value: "168h" },
	{ label: "Last 30 days", value: "720h" },
];

const LINE_COUNTS = [100, 300, 500, 1000, 5000];

interface Props {
	containerId: string;
	serverId?: string | null;
	runType: "swarm" | "native";
	serviceId?: string;
}

// Sentinel the container-picker views fall back to before a real container
// is selected/auto-selected — querying logs for it just surfaces Docker's
// raw "No such container: select-a-container" daemon error.
const PLACEHOLDER_CONTAINER_ID = "select-a-container";

export const priorities = [
	{
		label: "Info",
		value: "info",
	},
	{
		label: "Success",
		value: "success",
	},
	{
		label: "Warning",
		value: "warning",
	},
	{
		label: "Debug",
		value: "debug",
	},
	{
		label: "Error",
		value: "error",
	},
];

export const DockerLogsId: React.FC<Props> = ({
	containerId,
	serverId,
	runType,
	serviceId,
}) => {
	const hasContainer =
		!!containerId && containerId !== PLACEHOLDER_CONTAINER_ID;

	const { data } = api.docker.getConfig.useQuery(
		{
			containerId,
			serverId: serverId ?? undefined,
		},
		{
			enabled: hasContainer,
		},
	);

	const [rawLogs, setRawLogs] = React.useState("");
	const [filteredLogs, setFilteredLogs] = React.useState<LogLine[]>([]);
	const [lines, setLines] = React.useState<number>(100);
	const [search, setSearch] = React.useState<string>("");
	const [showTimestamp, setShowTimestamp] = React.useState(true);
	const [since, setSince] = React.useState<TimeFilter>("all");
	const [typeFilter, setTypeFilter] = React.useState<string[]>([]);
	const [isPaused, setIsPaused] = React.useState(false);
	const [messageBuffer, setMessageBuffer] = React.useState<string[]>([]);
	const isPausedRef = useRef(false);
	const [isLoading, setIsLoading] = React.useState(false);
	const [linesText, setLinesText] = React.useState("100");

	const handleLines = (lines: number) => {
		setRawLogs("");
		setFilteredLogs([]);
		setMessageBuffer([]);
		setLines(lines);
	};

	const handleSince = (value: TimeFilter) => {
		setRawLogs("");
		setFilteredLogs([]);
		setMessageBuffer([]);
		setSince(value);
	};

	const handlePauseResume = () => {
		if (isPaused) {
			// Resume: Apply all buffered messages
			if (messageBuffer.length > 0) {
				const bufferedContent = messageBuffer.join("");
				setRawLogs((prev) => {
					const updated = prev + bufferedContent;
					const splitLines = updated.split("\n");
					if (splitLines.length > lines) {
						return splitLines.slice(-lines).join("\n");
					}
					return updated;
				});
				setMessageBuffer([]);
			}
		}
		const newPausedState = !isPaused;
		setIsPaused(newPausedState);
		isPausedRef.current = newPausedState;
	};

	useEffect(() => {
		if (!hasContainer) return;

		let isCurrentConnection = true;
		let noDataTimeout: NodeJS.Timeout;
		setIsLoading(true);
		setRawLogs("");
		setFilteredLogs([]);
		setMessageBuffer([]);
		// Reset pause state when container changes
		setIsPaused(false);
		isPausedRef.current = false;

		const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
		const params = new globalThis.URLSearchParams({
			containerId,
			tail: lines.toString(),
			since,
			search,
			runType,
		});

		if (serverId) {
			params.append("serverId", serverId);
		}

		if (serviceId) {
			params.append("serviceId", serviceId);
		}

		const wsUrl = `${protocol}//${
			window.location.host
		}/docker-container-logs?${params.toString()}`;
		const ws = new WebSocket(wsUrl);

		const resetNoDataTimeout = () => {
			if (noDataTimeout) clearTimeout(noDataTimeout);
			noDataTimeout = setTimeout(() => {
				if (isCurrentConnection) {
					setIsLoading(false);
				}
			}, 2000); // Wait 2 seconds for data before showing "No logs found"
		};

		ws.onopen = () => {
			if (!isCurrentConnection) {
				ws.close();
				return;
			}
			resetNoDataTimeout();
		};

		ws.onmessage = (e) => {
			if (!isCurrentConnection) return;

			if (isPausedRef.current) {
				// When paused, buffer the messages instead of displaying them
				setMessageBuffer((prev) => [...prev, e.data]);
			} else {
				// When not paused, display messages normally
				setRawLogs((prev) => {
					const updated = prev + e.data;
					const splitLines = updated.split("\n");
					if (splitLines.length > lines) {
						return splitLines.slice(-lines).join("\n");
					}
					return updated;
				});
			}

			setIsLoading(false);
			if (noDataTimeout) clearTimeout(noDataTimeout);
		};

		ws.onerror = (error) => {
			if (!isCurrentConnection) return;
			console.error("WebSocket error:", error);
			setIsLoading(false);
			if (noDataTimeout) clearTimeout(noDataTimeout);
		};

		ws.onclose = (e) => {
			if (!isCurrentConnection) return;
			console.log("WebSocket closed:", e.reason);
			setIsLoading(false);
			if (noDataTimeout) clearTimeout(noDataTimeout);
		};

		return () => {
			isCurrentConnection = false;
			if (noDataTimeout) clearTimeout(noDataTimeout);
			if (ws.readyState === WebSocket.OPEN) {
				ws.close();
			}
		};
	}, [containerId, serverId, serviceId, lines, search, since]);

	const handleDownload = () => {
		const logContent = filteredLogs
			.map(
				({ timestamp, message }: { timestamp: Date | null; message: string }) =>
					`${timestamp?.toISOString() || "No timestamp"} ${message}`,
			)
			.join("\n");

		const blob = new Blob([logContent], { type: "text/plain" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		const appName = data.Name.replace("/", "") || "app";
		const isoDate = new Date().toISOString();
		a.href = url;
		a.download = `${appName}-${isoDate.slice(0, 10).replace(/-/g, "")}_${isoDate
			.slice(11, 19)
			.replace(/:/g, "")}.log.txt`;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
	};

	const copyText = filteredLogs
		.map(({ timestamp, message }) =>
			showTimestamp
				? `${timestamp?.toISOString() || "No timestamp"} ${message}`
				: message,
		)
		.join("\n");

	const handleFilter = (logs: LogLine[]) => {
		return logs.filter((log) => {
			const logType = getLogType(log.message).type;

			if (typeFilter.length === 0) {
				return true;
			}

			return typeFilter.includes(logType);
		});
	};

	// Sync isPausedRef with isPaused state
	useEffect(() => {
		isPausedRef.current = isPaused;
	}, [isPaused]);

	useEffect(() => {
		setRawLogs("");
		setFilteredLogs([]);
		setMessageBuffer([]);
	}, [containerId]);

	useEffect(() => {
		const logs = parseLogs(rawLogs);
		const filtered = handleFilter(logs);
		setFilteredLogs(filtered);
	}, [rawLogs, search, lines, since, typeFilter]);

	const applyLines = (text: string) => {
		const next = Number.parseInt(text.replace(/[^0-9]/g, ""), 10);
		if (Number.isNaN(next) || next <= 0) {
			setLinesText(String(lines));
			return;
		}
		setLinesText(String(next));
		if (next !== lines) handleLines(next);
	};

	const typeOptions = priorities.map((p) => ({
		value: p.value,
		label: p.label,
	}));

	return (
		<SpaceBetween size="s">
			<div className="flex flex-wrap items-center gap-2">
				<div className="min-w-48 flex-1">
					<TextFilter
						filteringText={search}
						onChange={({ detail }) => setSearch(detail.filteringText)}
						filteringPlaceholder="Search logs"
						filteringAriaLabel="Search logs"
					/>
				</div>
				<div className="w-36">
					<Autosuggest
						value={linesText}
						onChange={({ detail }) => setLinesText(detail.value)}
						onSelect={({ detail }) => applyLines(detail.value)}
						onBlur={() => applyLines(linesText)}
						options={LINE_COUNTS.map((n) => ({
							value: String(n),
							label: `${n} lines`,
						}))}
						enteredTextLabel={(value) => `Use ${value} lines`}
						ariaLabel="Number of lines"
						placeholder="Lines"
					/>
				</div>
				<div className="w-40">
					<Select
						selectedOption={
							TIME_RANGES.find((r) => r.value === since) ?? TIME_RANGES[0]!
						}
						onChange={({ detail }) =>
							handleSince(detail.selectedOption.value as TimeFilter)
						}
						options={TIME_RANGES}
						ariaLabel="Time range"
					/>
				</div>
				<div className="w-44">
					<Multiselect
						selectedOptions={typeOptions.filter((o) =>
							typeFilter.includes(o.value),
						)}
						onChange={({ detail }) =>
							setTypeFilter(detail.selectedOptions.map((o) => o.value ?? ""))
						}
						options={typeOptions}
						placeholder="All log types"
						hideTokens
						ariaLabel="Log types"
					/>
				</div>
				<Toggle
					checked={showTimestamp}
					onChange={({ detail }) => setShowTimestamp(detail.checked)}
				>
					Timestamps
				</Toggle>
				<SpaceBetween direction="horizontal" size="xs">
					<Button
						iconName={isPaused ? "caret-right-filled" : "pause"}
						onClick={handlePauseResume}
						ariaLabel={isPaused ? "Resume logs" : "Pause logs"}
					>
						{isPaused ? "Resume" : "Pause"}
					</Button>
					<CopyToClipboard
						variant="icon"
						textToCopy={copyText}
						copySuccessText="Copied the logs"
						copyErrorText="Couldn't copy the logs"
						disabled={filteredLogs.length === 0}
					/>
					<Button
						iconName="download"
						variant="icon"
						ariaLabel="Download logs"
						onClick={handleDownload}
						disabled={filteredLogs.length === 0 || !data?.Name}
					/>
					<AnalyzeLogs logs={filteredLogs} context="runtime" />
				</SpaceBetween>
			</div>
			{isPaused && (
				<Alert type="info">
					Logs are paused
					{messageBuffer.length > 0 &&
						`, ${messageBuffer.length} messages buffered`}
					.
				</Alert>
			)}
			<VirtualLogList
				logs={filteredLogs}
				searchTerm={search}
				noTimestamp={!showTimestamp}
				className="h-[50vh] rounded-md bg-[#fafafa] px-0 py-2 sm:h-[720px] dark:bg-[#050506]"
			>
				{isLoading ? (
					<div className="flex h-full items-center justify-center">
						<Spinner size="large" />
					</div>
				) : (
					<div className="flex h-full items-center justify-center px-8 text-center text-sm text-muted-foreground">
						{hasContainer
							? "No logs found."
							: "Choose a container above to view its logs. If none are listed, make sure the service is deployed and running."}
					</div>
				)}
			</VirtualLogList>
		</SpaceBetween>
	);
};
