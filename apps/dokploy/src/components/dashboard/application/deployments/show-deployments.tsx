import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useEffect, useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { DateTooltip } from "~/components/shared/date-tooltip";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";
import { ShowRollbackSettings } from "../rollbacks/show-rollback-settings";
import { CancelQueues } from "./cancel-queues";
import { ClearDeployments } from "./clear-deployments";
import { KillBuild } from "./kill-build";
import { RefreshToken } from "./refresh-token";
import { DeploymentLogs, ShowDeployment } from "./show-deployment";

interface Props {
	id: string;
	type:
		| "application"
		| "compose"
		| "schedule"
		| "server"
		| "backup"
		| "previewDeployment"
		| "volumeBackup";
	refreshToken?: string;
	serverId?: string;
	/** Inside a modal: show logs in place instead of opening another modal. */
	embedded?: boolean;
}

type Deployment = RouterOutputs["deployment"]["all"][number];

const STATUS: Record<
	Deployment["status"] & string,
	{ type: StatusIndicatorProps.Type; label: string }
> = {
	running: { type: "in-progress", label: "Running" },
	done: { type: "success", label: "Done" },
	error: { type: "error", label: "Error" },
	cancelled: { type: "stopped", label: "Cancelled" },
};

const STUCK_AFTER_MS = 10 * 60 * 1000;

const formatDuration = (seconds: number) => {
	if (seconds < 60) return `${seconds}s`;
	return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};

export const ShowDeployments = ({
	id,
	type,
	refreshToken,
	serverId,
	embedded,
}: Props) => {
	const [activeLog, setActiveLog] = useState<Deployment | null>(null);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"kill" | "rollback" | "delete" | null>(
		null,
	);
	const [rollbackOpen, setRollbackOpen] = useState(false);
	const { data: deployments = [], isPending } =
		api.deployment.allByType.useQuery(
			{ id, type },
			{ enabled: !!id, refetchInterval: 1000 },
		);
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const rollback = api.rollback.rollback.useMutation();
	const killProcess = api.deployment.killProcess.useMutation();
	const removeDeployment = api.deployment.removeDeployment.useMutation();
	const cancelApp = api.application.cancelDeployment.useMutation();
	const cancelCompose = api.compose.cancelDeployment.useMutation();

	const [origin, setOrigin] = useState("");
	useEffect(() => setOrigin(document.location.origin), []);
	const webhookUrl = `${origin}/api/deploy${type === "compose" ? "/compose" : ""}/${refreshToken}`;

	const isService = type === "application" || type === "compose";
	const selected = deployments.find((d) => d.deploymentId === selectedId);

	const stuckDeployment = useMemo(() => {
		const latest = deployments[0];
		if (!isCloud || !latest || latest.status !== "running" || !latest.startedAt)
			return null;
		return Date.now() - new Date(latest.startedAt).getTime() > STUCK_AFTER_MS
			? latest
			: null;
	}, [isCloud, deployments]);

	const cancelStuck = async () => {
		try {
			if (type === "application")
				await cancelApp.mutateAsync({ applicationId: id });
			else if (type === "compose")
				await cancelCompose.mutateAsync({ composeId: id });
			notify("success", { header: "Deployment cancellation requested" });
		} catch (error) {
			notify("error", {
				header: "Failed to cancel the deployment",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	if (embedded && activeLog) {
		return (
			<SpaceBetween size="m">
				<Header
					variant="h2"
					actions={<Button onClick={() => setActiveLog(null)}>Back</Button>}
				>
					Deployment logs
				</Header>
				<DeploymentLogs
					logPath={activeLog.logPath}
					serverId={activeLog.buildServerId || serverId}
					errorMessage={activeLog.errorMessage || ""}
				/>
			</SpaceBetween>
		);
	}

	return (
		<SpaceBetween size="m">
			{stuckDeployment && isService && (
				<Alert
					type="warning"
					header="The build looks stuck"
					action={
						<Button
							loading={cancelApp.isPending || cancelCompose.isPending}
							onClick={cancelStuck}
						>
							Cancel deployment
						</Button>
					}
				>
					It has been running for more than 10 minutes.
				</Alert>
			)}
			{refreshToken && (
				<FormField
					label="Deploy webhook"
					description="Call this URL from your git provider or registry to redeploy."
				>
					<SpaceBetween direction="horizontal" size="xs" alignItems="center">
						<CopyToClipboard
							variant="inline"
							textToCopy={webhookUrl}
							copyButtonAriaLabel="Copy webhook URL"
							copySuccessText="Webhook URL copied"
							copyErrorText="Couldn't copy the URL"
						/>
						{isService && <RefreshToken id={id} type={type} />}
					</SpaceBetween>
				</FormField>
			)}
			<Table
				variant={embedded ? "embedded" : "container"}
				loading={isPending}
				loadingText="Loading deployments"
				items={deployments}
				trackBy="deploymentId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.deploymentId ?? null)
				}
				wrapLines
				header={
					<Header
						counter={deployments.length ? `(${deployments.length})` : undefined}
						description={`The last 10 deployments of this ${type}.`}
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								{isService && <ClearDeployments id={id} type={type} />}
								{isService && <KillBuild id={id} type={type} />}
								{isService && <CancelQueues id={id} type={type} />}
								{type === "application" && (
									<Button onClick={() => setRollbackOpen(true)}>
										Rollback settings
									</Button>
								)}
								<ButtonDropdown
									disabled={!selected}
									items={[
										{
											id: "kill",
											text: "Kill process",
											disabled: !(
												selected?.pid && selected.status === "running"
											),
										},
										...(type === "application"
											? [
													{
														id: "rollback",
														text: "Roll back to this deployment",
														disabled: !(
															selected?.rollback && selected.status === "done"
														),
													},
												]
											: []),
										{
											id: "delete",
											text: "Delete",
											disabled: !(
												selected?.status === "done" ||
												selected?.status === "error"
											),
										},
									]}
									onItemClick={({ detail }) =>
										setDialog(detail.id as "kill" | "rollback" | "delete")
									}
								>
									Actions
								</ButtonDropdown>
								<Button
									variant="primary"
									disabled={!selected}
									onClick={() => selected && setActiveLog(selected)}
								>
									View logs
								</Button>
							</SpaceBetween>
						}
					>
						Deployments
					</Header>
				}
				columnDefinitions={[
					{
						id: "status",
						header: "Status",
						cell: (d) => {
							const s = STATUS[d.status ?? "running"];
							return <StatusIndicator type={s.type}>{s.label}</StatusIndicator>;
						},
					},
					{
						id: "title",
						header: "Description",
						cell: (d) => (
							<SpaceBetween size="xxxs">
								<span className="line-clamp-3 whitespace-pre-wrap">
									{d.title?.trim() || "-"}
								</span>
								{d.description?.trim() && (
									<Box variant="small" fontSize="body-s">
										<span className="font-mono break-all">{d.description}</span>
									</Box>
								)}
							</SpaceBetween>
						),
					},
					{
						id: "created",
						header: "Started",
						cell: (d) => <DateTooltip date={d.createdAt} />,
					},
					{
						id: "duration",
						header: "Duration",
						cell: (d) =>
							d.startedAt && d.finishedAt
								? formatDuration(
										Math.floor(
											(new Date(d.finishedAt).getTime() -
												new Date(d.startedAt).getTime()) /
												1000,
										),
									)
								: "-",
					},
				]}
				empty={
					<Box textAlign="center" color="inherit" padding="l">
						<b>No deployments yet</b>
					</Box>
				}
			/>
			{!embedded && (
				<ShowDeployment
					serverId={activeLog?.buildServerId || serverId}
					open={Boolean(activeLog && activeLog.logPath !== null)}
					onClose={() => setActiveLog(null)}
					logPath={activeLog?.logPath || ""}
					errorMessage={activeLog?.errorMessage || ""}
				/>
			)}
			{type === "application" && (
				<ShowRollbackSettings
					applicationId={id}
					open={rollbackOpen}
					onOpenChange={setRollbackOpen}
				/>
			)}
			{selected && (
				<>
					<DialogAction
						open={dialog === "kill"}
						onOpenChange={(o) => setDialog(o ? "kill" : null)}
						title="Kill process"
						confirmLabel="Kill"
						description="Stops the build process of this deployment immediately."
						onClick={async () => {
							await killProcess
								.mutateAsync({ deploymentId: selected.deploymentId })
								.then(() => notify("success", { header: "Process killed" }))
								.catch(() =>
									notify("error", { header: "Error killing the process" }),
								);
						}}
					/>
					<DialogAction
						open={dialog === "rollback"}
						onOpenChange={(o) => setDialog(o ? "rollback" : null)}
						title="Roll back to this deployment"
						confirmLabel="Roll back"
						description="The image is pulled from the registry first, so the application takes a few seconds to come back."
						onClick={async () => {
							if (!selected.rollback) return;
							await rollback
								.mutateAsync({ rollbackId: selected.rollback.rollbackId })
								.then(() => notify("success", { header: "Rollback started" }))
								.catch(() =>
									notify("error", { header: "Error starting the rollback" }),
								);
						}}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(o) => setDialog(o ? "delete" : null)}
						title="Delete deployment"
						confirmLabel="Delete"
						description="Deletes this deployment record and its logs. This can't be undone."
						onClick={async () => {
							await removeDeployment
								.mutateAsync({ deploymentId: selected.deploymentId })
								.then(() => {
									setSelectedId(null);
									notify("success", { header: "Deployment deleted" });
								})
								.catch(() =>
									notify("error", { header: "Error deleting the deployment" }),
								);
						}}
					/>
				</>
			)}
		</SpaceBetween>
	);
};
