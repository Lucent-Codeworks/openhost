import Box from "@cloudscape-design/components/box";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Toggle from "@cloudscape-design/components/toggle";
import { useEffect, useMemo, useState } from "react";
import { AnalyzeLogs } from "~/components/dashboard/docker/logs/analyze-logs";
import { type LogLine, parseLogs } from "../../docker/logs/utils";
import { VirtualLogList } from "../../docker/logs/virtual-log-list";

interface Props {
	logPath: string | null;
	open: boolean;
	onClose: () => void;
	serverId?: string;
	errorMessage?: string;
}

const EXTRA_LOGS_MARKER =
	"===================================EXTRA LOGS============================================";

/** The live log stream of one deployment, with copy and analyze actions. */
export const DeploymentLogs = ({
	logPath,
	serverId,
	errorMessage,
}: {
	logPath: string | null;
	serverId?: string;
	errorMessage?: string;
}) => {
	const [data, setData] = useState("");
	const [showExtraLogs, setShowExtraLogs] = useState(false);

	useEffect(() => {
		if (!logPath) return;
		setData("");
		const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
		const ws = new WebSocket(
			`${protocol}//${window.location.host}/listen-deployment?logPath=${logPath}${serverId ? `&serverId=${serverId}` : ""}`,
		);
		ws.onmessage = (e) => setData((current) => current + e.data);
		ws.onerror = (error) => console.error("WebSocket error: ", error);
		return () => {
			if (ws.readyState === WebSocket.OPEN) ws.close();
		};
	}, [logPath]);

	const filteredLogs = useMemo(() => {
		const logs = parseLogs(data);
		if (!serverId || showExtraLogs) return logs;
		const marker = logs.findIndex((l) => l.message.includes(EXTRA_LOGS_MARKER));
		return marker === -1 ? logs : logs.slice(0, marker);
	}, [data, serverId, showExtraLogs]);

	const logText = filteredLogs
		.map(({ timestamp, message }: LogLine) =>
			`${timestamp?.toISOString() || ""} ${message}`.trim(),
		)
		.join("\n");

	return (
		<SpaceBetween size="s">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<Box color="text-body-secondary">{filteredLogs.length} lines</Box>
				<SpaceBetween direction="horizontal" size="xs" alignItems="center">
					{serverId && (
						<Toggle
							checked={showExtraLogs}
							onChange={({ detail }) => setShowExtraLogs(detail.checked)}
						>
							Show extra logs
						</Toggle>
					)}
					<AnalyzeLogs logs={filteredLogs} context="build" />
					<CopyToClipboard
						variant="button"
						textToCopy={logText}
						copyButtonText="Copy"
						copySuccessText="Logs copied"
						copyErrorText="Couldn't copy the logs"
						disabled={filteredLogs.length === 0}
					/>
				</SpaceBetween>
			</div>
			<VirtualLogList
				logs={
					filteredLogs.length > 0 ? filteredLogs : parseLogs(errorMessage || "")
				}
				noTimestamp
				className="h-[65vh]"
			>
				<Box textAlign="center" padding="xxl">
					<StatusIndicator type="loading">Waiting for logs</StatusIndicator>
				</Box>
			</VirtualLogList>
		</SpaceBetween>
	);
};

export const ShowDeployment = ({
	logPath,
	open,
	onClose,
	serverId,
	errorMessage,
}: Props) => (
	<Modal visible={open} onDismiss={onClose} size="max" header="Deployment logs">
		{open && (
			<DeploymentLogs
				logPath={logPath}
				serverId={serverId}
				errorMessage={errorMessage}
			/>
		)}
	</Modal>
);
