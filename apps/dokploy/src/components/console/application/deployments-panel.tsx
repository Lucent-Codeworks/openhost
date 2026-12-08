import copy from "copy-to-clipboard";
import { ChevronDown, Copy, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { ShowDeployment } from "~/components/dashboard/application/deployments/show-deployment";
import { ShowRollbackSettings } from "~/components/dashboard/application/rollbacks/show-rollback-settings";
import { DateTooltip } from "~/components/shared/date-tooltip";
import { DialogAction } from "~/components/shared/dialog-action";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { api, type RouterOutputs } from "~/utils/api";
import { Container, ContainerHeader } from "../container";
import { KeyValueGrid } from "../key-value-grid";
import { notify } from "../notify";
import { type ResourceColumn, ResourceTable } from "../resource-table";
import { StatusIndicator, type StatusType } from "../status-indicator";

type Deployment = RouterOutputs["deployment"]["allByType"][number];
type Application = RouterOutputs["application"]["one"];

const STATUS: Record<
	NonNullable<Deployment["status"]>,
	{ type: StatusType; label: string }
> = {
	running: { type: "in-progress", label: "In progress" },
	done: { type: "success", label: "Succeeded" },
	error: { type: "error", label: "Failed" },
	cancelled: { type: "stopped", label: "Cancelled" },
};

// Matches the classic page's cloud warning for builds that never finish.
const STUCK_AFTER_MS = 10 * 60 * 1000;

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

const keepMenuOpen = (event: Event) => event.preventDefault();

const formatDuration = (ms: number) => {
	const seconds = Math.max(0, Math.round(ms / 1000));
	if (seconds < 60) return `${seconds}s`;
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
	return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

const duration = (deployment: Deployment, now: number) => {
	if (!deployment.startedAt) return null;
	const start = new Date(deployment.startedAt).getTime();
	if (deployment.finishedAt) {
		return formatDuration(new Date(deployment.finishedAt).getTime() - start);
	}
	return deployment.status === "running"
		? `${formatDuration(now - start)} so far`
		: null;
};

const WebhookPanel = ({
	application,
	canRegenerate,
}: {
	application: Application;
	canRegenerate: boolean;
}) => {
	const utils = api.useUtils();
	const regenerate = api.application.refreshToken.useMutation();
	const [origin, setOrigin] = useState("");
	useEffect(() => setOrigin(window.location.origin), []);
	const { applicationId, refreshToken } = application;
	const url = `${origin}/api/deploy/${refreshToken}`;

	const onRegenerate = async () => {
		try {
			await regenerate.mutateAsync({ applicationId });
			await utils.application.one.invalidate({ applicationId });
			notify("success", {
				header: "Webhook URL regenerated",
				content:
					"Update it wherever the old URL was used; the old one no longer deploys.",
			});
		} catch (error) {
			notify("error", {
				header: "Couldn't regenerate the webhook URL",
				content: errorMessage(error),
			});
		}
	};

	return (
		<Container
			header={
				<ContainerHeader
					title="Deploy webhook"
					description="A POST to this URL deploys the application. Use it from a registry, CI or a git host that isn't connected."
					actions={
						canRegenerate && (
							<DialogAction
								title="Regenerate the webhook URL?"
								description="The current URL stops working straight away. Anything that calls it has to be updated."
								type="destructive"
								onClick={onRegenerate}
							>
								<Button variant="outline" size="sm">
									Regenerate
								</Button>
							</DialogAction>
						)
					}
				/>
			}
		>
			<KeyValueGrid
				columns={1}
				items={[
					{
						label: "Webhook URL",
						value: refreshToken ? (
							<span className="inline-flex max-w-full items-center gap-2">
								<code className="break-all font-mono text-xs">{url}</code>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label="Copy webhook URL"
									onClick={() => {
										copy(url);
										notify("success", { header: "Webhook URL copied" });
									}}
								>
									<Copy />
								</Button>
							</span>
						) : null,
						hint: "Keep it private: anyone with the URL can trigger a deploy.",
					},
				]}
			/>
		</Container>
	);
};

export const DeploymentsPanel = ({
	application,
}: {
	application: Application;
}) => {
	const { applicationId, name } = application;
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const canDeploy = !!permissions?.deployment.create;
	const canCancel = !!permissions?.deployment.cancel;
	const canConfigure = !!permissions?.service.create;

	const {
		data: deployments = [],
		isPending,
		isFetching,
		refetch,
	} = api.deployment.allByType.useQuery(
		{ id: applicationId, type: "application" },
		{
			// Fast while a build streams its status, slow otherwise.
			refetchInterval: (query) =>
				query.state.data?.some((d) => d.status === "running") ? 2000 : 15000,
		},
	);

	const rollback = api.rollback.rollback.useMutation();
	const killProcess = api.deployment.killProcess.useMutation();
	const removeDeployment = api.deployment.removeDeployment.useMutation();
	const cancelDeployment = api.application.cancelDeployment.useMutation();
	const killBuild = api.application.killBuild.useMutation();
	const cleanQueues = api.application.cleanQueues.useMutation();
	const clearDeployments = api.application.clearDeployments.useMutation();

	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [logsFor, setLogsFor] = useState<Deployment | null>(null);
	const selected = deployments.find((d) => d.deploymentId === selectedId);
	const now = Date.now();

	const newest = deployments[0];
	const stuck =
		!!isCloud &&
		newest?.status === "running" &&
		!!newest.startedAt &&
		now - new Date(newest.startedAt).getTime() > STUCK_AFTER_MS;

	const run = async (
		action: () => Promise<unknown>,
		success: string,
		failure: string,
	) => {
		try {
			await action();
			notify("success", { header: success });
			await Promise.all([
				refetch(),
				utils.application.one.invalidate({ applicationId }),
			]);
		} catch (error) {
			notify("error", { header: failure, content: errorMessage(error) });
		}
	};

	const columns: ResourceColumn<Deployment>[] = [
		{
			id: "title",
			header: "Deployment",
			isRowHeader: true,
			cell: (d) => (
				<div className="min-w-0 max-w-xl">
					<button
						type="button"
						onClick={() => setLogsFor(d)}
						disabled={!d.logPath}
						title={d.title ?? undefined}
						className="line-clamp-2 text-left text-primary hover:underline disabled:text-foreground disabled:no-underline"
					>
						{d.title?.trim() || "Deployment"}
					</button>
					{d.description?.trim() && (
						<div className="truncate font-mono text-xs text-muted-foreground">
							{d.description}
						</div>
					)}
				</div>
			),
		},
		{
			id: "status",
			header: "Status",
			cell: (d) => {
				const status = STATUS[d.status ?? "done"];
				return (
					<div>
						<StatusIndicator type={status.type}>{status.label}</StatusIndicator>
						{d.rollback && d.status === "done" && (
							<div className="text-xs text-muted-foreground">Can roll back</div>
						)}
					</div>
				);
			},
		},
		{
			id: "created",
			header: "Started",
			sortValue: (d) => new Date(d.createdAt).getTime(),
			cell: (d) => <DateTooltip date={d.createdAt} />,
		},
		{
			id: "duration",
			header: "Duration",
			cell: (d) => duration(d, now),
		},
	];

	const selectedCanRollback =
		!!selected?.rollback && selected.status === "done";
	const selectedCanDelete =
		selected?.status === "done" || selected?.status === "error";
	const selectedCanKill = !!selected?.pid && selected.status === "running";
	const anyRowAction =
		canDeploy && (selectedCanRollback || selectedCanDelete || selectedCanKill);

	return (
		<div className="flex flex-col gap-4">
			{stuck && canCancel && (
				<Container>
					<div className="flex flex-wrap items-center justify-between gap-3">
						<div>
							<StatusIndicator type="warning">
								The current build has been running for over 10 minutes
							</StatusIndicator>
							<p className="mt-1 text-sm text-muted-foreground">
								It may be stuck. Cancelling stops it and leaves the running
								version in place.
							</p>
						</div>
						<Button
							variant="outline"
							size="sm"
							isLoading={cancelDeployment.isPending}
							onClick={() =>
								run(
									() => cancelDeployment.mutateAsync({ applicationId }),
									"Cancellation requested",
									"Couldn't cancel the deployment",
								)
							}
						>
							Cancel deployment
						</Button>
					</div>
				</Container>
			)}

			<Container
				disableContentPadding
				header={
					<ContainerHeader
						title="Deployments"
						counter={deployments.length}
						description="The most recent deployments; older ones are removed automatically."
						actions={
							<>
								<Button
									variant="outline"
									size="icon-sm"
									onClick={() => void refetch()}
									disabled={isFetching}
									aria-label="Refresh deployments"
								>
									<RotateCw
										className={isFetching ? "animate-spin" : undefined}
									/>
								</Button>
								<Button
									variant="outline"
									size="sm"
									disabled={!selected?.logPath}
									onClick={() => selected && setLogsFor(selected)}
								>
									View logs
								</Button>
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button variant="outline" size="sm">
											Actions
											<ChevronDown className="opacity-70" />
										</Button>
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end" className="w-64">
										<DropdownMenuLabel className="text-xs text-muted-foreground">
											{selected ? "Selected deployment" : "Select a deployment"}
										</DropdownMenuLabel>
										{selected && canDeploy && selectedCanRollback && (
											<DialogAction
												title={`Roll ${name} back to this deployment?`}
												description="The image from this deployment is pulled from the registry and started. It can take a few seconds."
												type="default"
												onClick={() =>
													run(
														() =>
															rollback.mutateAsync({
																// Checked by selectedCanRollback.
																rollbackId: selected.rollback!.rollbackId,
															}),
														"Rollback started",
														"Couldn't roll back",
													)
												}
											>
												<DropdownMenuItem onSelect={keepMenuOpen}>
													Roll back to this deployment
												</DropdownMenuItem>
											</DialogAction>
										)}
										{selected && canDeploy && selectedCanKill && (
											<DialogAction
												title="Kill this build process?"
												description="Stops the build immediately. The running version stays in place."
												type="destructive"
												onClick={() =>
													run(
														() =>
															killProcess.mutateAsync({
																deploymentId: selected.deploymentId,
															}),
														"Build process killed",
														"Couldn't kill the build process",
													)
												}
											>
												<DropdownMenuItem onSelect={keepMenuOpen}>
													Kill build process
												</DropdownMenuItem>
											</DialogAction>
										)}
										{selected && canDeploy && selectedCanDelete && (
											<DialogAction
												title="Delete this deployment?"
												description="Removes the record and its log. This can't be undone."
												type="destructive"
												onClick={async () => {
													await run(
														() =>
															removeDeployment.mutateAsync({
																deploymentId: selected.deploymentId,
															}),
														"Deployment deleted",
														"Couldn't delete the deployment",
													);
													setSelectedId(null);
												}}
											>
												<DropdownMenuItem
													onSelect={keepMenuOpen}
													variant="destructive"
												>
													Delete
												</DropdownMenuItem>
											</DialogAction>
										)}
										{selected && !anyRowAction && (
											<DropdownMenuItem disabled>
												No actions for this deployment
											</DropdownMenuItem>
										)}

										{(canCancel || canDeploy || canConfigure) && (
											<>
												<DropdownMenuSeparator />
												<DropdownMenuLabel className="text-xs text-muted-foreground">
													All deployments
												</DropdownMenuLabel>
											</>
										)}
										{canCancel && (
											<>
												<DialogAction
													title="Cancel queued deployments?"
													description="Deployments waiting in the queue are dropped. One that's already building keeps going."
													type="default"
													onClick={() =>
														run(
															() => cleanQueues.mutateAsync({ applicationId }),
															"Queued deployments cancelled",
															"Couldn't cancel queued deployments",
														)
													}
												>
													<DropdownMenuItem onSelect={keepMenuOpen}>
														Cancel queued deployments
													</DropdownMenuItem>
												</DialogAction>
												<DialogAction
													title="Stop the current build?"
													description="Kills the build that's running now. The running version stays in place."
													type="destructive"
													onClick={() =>
														run(
															() => killBuild.mutateAsync({ applicationId }),
															"Build stopped",
															"Couldn't stop the build",
														)
													}
												>
													<DropdownMenuItem onSelect={keepMenuOpen}>
														Stop current build
													</DropdownMenuItem>
												</DialogAction>
											</>
										)}
										{canDeploy && (
											<DialogAction
												title="Clear old deployments?"
												description="Deletes every deployment record and log except the active one, the most recent successful deployment."
												type="destructive"
												onClick={() =>
													run(
														() =>
															clearDeployments.mutateAsync({ applicationId }),
														"Old deployments cleared",
														"Couldn't clear old deployments",
													)
												}
											>
												<DropdownMenuItem onSelect={keepMenuOpen}>
													Clear old deployments
												</DropdownMenuItem>
											</DialogAction>
										)}
										{canConfigure && (
											<ShowRollbackSettings applicationId={applicationId}>
												<DropdownMenuItem onSelect={keepMenuOpen}>
													Configure rollbacks
												</DropdownMenuItem>
											</ShowRollbackSettings>
										)}
									</DropdownMenuContent>
								</DropdownMenu>
							</>
						}
					/>
				}
			>
				<ResourceTable
					tableId="application-deployments"
					ariaLabel="Deployments"
					items={deployments}
					columns={columns}
					getRowId={(d) => d.deploymentId}
					loading={isPending}
					selection={{
						mode: "single",
						selectedId,
						onChange: setSelectedId,
					}}
					defaultSort={{ columnId: "created", desc: true }}
					empty={
						<div className="flex flex-col items-center gap-1 py-6 text-sm">
							<span className="font-bold">No deployments yet</span>
							<span className="text-muted-foreground">
								Deploy the application to see its builds here.
							</span>
						</div>
					}
				/>
			</Container>

			{application.refreshToken && (
				<WebhookPanel application={application} canRegenerate={canConfigure} />
			)}

			<ShowDeployment
				serverId={logsFor?.buildServerId || application.serverId || ""}
				open={!!logsFor?.logPath}
				onClose={() => setLogsFor(null)}
				logPath={logsFor?.logPath || ""}
				errorMessage={logsFor?.errorMessage || ""}
			/>
		</div>
	);
};
