import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { useFollow } from "~/components/console/use-follow";
import { api, type RouterOutputs } from "~/utils/api";

type QueueRow = RouterOutputs["deployment"]["queueList"][number];

const STATE: Record<string, StatusIndicatorProps.Type> = {
	pending: "pending",
	waiting: "pending",
	active: "in-progress",
	delayed: "pending",
	completed: "success",
	failed: "error",
	cancelled: "stopped",
	paused: "stopped",
};

const formatTs = (ts?: number) =>
	ts == null ? "-" : new Date(ts).toLocaleString();

const jobLabel = (row: QueueRow) => {
	const d = row.data as {
		applicationType?: string;
		applicationId?: string;
		composeId?: string;
		previewDeploymentId?: string;
		titleLog?: string;
	} | null;
	if (!d) return String(row.id);
	if (d.titleLog) return d.titleLog;
	if (d.applicationId) return `Application ${d.applicationId.slice(0, 8)}…`;
	if (d.composeId) return `Compose ${d.composeId.slice(0, 8)}…`;
	if (d.previewDeploymentId)
		return `Preview ${d.previewDeploymentId.slice(0, 8)}…`;
	return `${d.applicationType ?? "job"} ${String(row.id)}`;
};

export function ShowQueueTable() {
	const follow = useFollow();
	const [selected, setSelected] = useState<QueueRow[]>([]);
	const { data: queue = [], isLoading } = api.deployment.queueList.useQuery(
		undefined,
		{ refetchInterval: 3000 },
	);
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const utils = api.useUtils();
	const invalidate = () => void utils.deployment.queueList.invalidate();
	const cancelApp = api.application.cancelDeployment.useMutation({
		onSuccess: invalidate,
	});
	const cancelCompose = api.compose.cancelDeployment.useMutation({
		onSuccess: invalidate,
	});

	const current = queue.find((r) => r.id === selected[0]?.id);
	const data = (current?.data ?? {}) as {
		applicationId?: unknown;
		composeId?: unknown;
	};
	const appId =
		typeof data.applicationId === "string" ? data.applicationId : undefined;
	const composeId =
		typeof data.composeId === "string" ? data.composeId : undefined;
	// Cancelling a running job is only wired up for the cloud queue.
	const canCancel =
		!!isCloud && current?.state === "active" && !!(appId || composeId);

	return (
		<Table
			variant="container"
			loading={isLoading}
			loadingText="Loading the queue"
			items={queue}
			trackBy={(r) => String(r.id)}
			selectionType={isCloud ? "single" : undefined}
			selectedItems={current ? [current] : []}
			onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
			wrapLines
			header={
				<Header
					counter={`(${queue.length})`}
					description="Deployment jobs waiting to run or running now."
					actions={
						isCloud && (
							<Button
								disabled={!canCancel}
								loading={cancelApp.isPending || cancelCompose.isPending}
								onClick={() => {
									if (appId) cancelApp.mutate({ applicationId: appId });
									else if (composeId) cancelCompose.mutate({ composeId });
								}}
							>
								Cancel deployment
							</Button>
						)
					}
				>
					Queue
				</Header>
			}
			empty={
				<Box textAlign="center" color="inherit" padding="l">
					<b>The queue is empty</b>
					<Box variant="p" color="inherit">
						Deployment jobs appear here while they're queued.
					</Box>
				</Box>
			}
			columnDefinitions={[
				{
					id: "label",
					header: "Job",
					isRowHeader: true,
					cell: (r) =>
						r.servicePath?.href ? (
							<Link href={r.servicePath.href} onFollow={follow}>
								{jobLabel(r)}
							</Link>
						) : (
							jobLabel(r)
						),
				},
				{
					id: "id",
					header: "Job ID",
					cell: (r) => <span className="font-mono">{String(r.id)}</span>,
				},
				{
					id: "type",
					header: "Type",
					cell: (r) =>
						((r.data as { applicationType?: string } | null)?.applicationType ??
							r.name) ||
						"-",
				},
				{
					id: "state",
					header: "State",
					cell: (r) => (
						<StatusIndicator type={STATE[r.state] ?? "info"}>
							{r.state}
						</StatusIndicator>
					),
				},
				{ id: "added", header: "Added", cell: (r) => formatTs(r.timestamp) },
				{
					id: "processed",
					header: "Processed",
					cell: (r) => formatTs(r.processedOn),
				},
				{
					id: "finished",
					header: "Finished",
					cell: (r) => formatTs(r.finishedOn),
				},
				{ id: "error", header: "Error", cell: (r) => r.failedReason ?? "-" },
			]}
		/>
	);
}
