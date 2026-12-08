import Box from "@cloudscape-design/components/box";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Toggle from "@cloudscape-design/components/toggle";
import { useEffect, useMemo, useRef, useState } from "react";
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

export const ShowDeployment = ({
	logPath,
	open,
	onClose,
	serverId,
	errorMessage,
}: Props) => {
	const [data, setData] = useState("");
	const [showExtraLogs, setShowExtraLogs] = useState(false);
	const wsRef = useRef<WebSocket | null>(null);

	useEffect(() => {
		if (!open || !logPath) return;
		setData("");
		const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
		const ws = new WebSocket(
			`${protocol}//${window.location.host}/listen-deployment?logPath=${logPath}${serverId ? `&serverId=${serverId}` : ""}`,
		);
		wsRef.current = ws;
		ws.onmessage = (e) => setData((current) => current + e.data);
		ws.onerror = (error) => console.error("WebSocket error: ", error);
		ws.onclose = () => {
			wsRef.current = null;
		};
		return () => {
			if (ws.readyState === WebSocket.OPEN) ws.close();
			wsRef.current = null;
		};
	}, [logPath, open]);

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

	const close = () => {
		onClose();
		setData("");
		if (wsRef.current?.readyState === WebSocket.OPEN) wsRef.current.close();
	};

	return (
		<Modal
			visible={open}
			onDismiss={close}
			size="max"
			header={
				<Header
					variant="h2"
					counter={`(${filteredLogs.length} lines)`}
					actions={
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
					}
				>
					Deployment logs
				</Header>
			}
		>
			<VirtualLogList
				logs={
					filteredLogs.length > 0 ? filteredLogs : parseLogs(errorMessage || "")
				}
				noTimestamp
				className="h-[70vh]"
			>
				<Box textAlign="center" padding="xxl">
					<StatusIndicator type="loading">Waiting for logs</StatusIndicator>
				</Box>
			</VirtualLogList>
		</Modal>
	);
};
