import { ChevronDown, ExternalLink, Settings2 } from "lucide-react";
import { useState } from "react";
import { ShowDeploymentsModal } from "~/components/dashboard/application/deployments/show-deployments-modal";
import { AddPreviewDomain } from "~/components/dashboard/application/preview-deployments/add-preview-domain";
import { ShowPreviewSettings } from "~/components/dashboard/application/preview-deployments/show-preview-settings";
import { ShowModalLogs } from "~/components/dashboard/settings/web-server/show-modal-logs";
import { DateTooltip } from "~/components/shared/date-tooltip";
import { DialogAction } from "~/components/shared/dialog-action";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { api, type RouterOutputs } from "~/utils/api";
import { Container, ContainerHeader } from "../container";
import { KeyValueGrid } from "../key-value-grid";
import { notify } from "../notify";
import { type ResourceColumn, ResourceTable } from "../resource-table";
import { DEPLOY_STATUS } from "../service-status";
import { StatusIndicator } from "../status-indicator";

type Application = RouterOutputs["application"]["one"];
type Preview = RouterOutputs["previewDeployment"]["all"][number];

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

const keepMenuOpen = (event: Event) => event.preventDefault();

const previewUrl = (preview: Preview) =>
	preview.domain
		? `${preview.domain.https ? "https" : "http"}://${preview.domain.host}${preview.domain.path || "/"}`
		: null;

const SettingsSummary = ({
	application,
	canConfigure,
}: {
	application: Application;
	canConfigure: boolean;
}) => {
	const active = !!application.isPreviewDeploymentsActive;
	// Only the GitHub webhook opens previews for pull requests.
	const supported = application.sourceType === "github";

	return (
		<Container
			header={
				<ContainerHeader
					title="Preview deployments"
					description="A separate deployment for each open pull request, removed when the pull request closes."
					actions={
						canConfigure && (
							<ShowPreviewSettings applicationId={application.applicationId}>
								<Button variant="outline" size="sm">
									<Settings2 aria-hidden />
									{active ? "Edit settings" : "Set up previews"}
								</Button>
							</ShowPreviewSettings>
						)
					}
				/>
			}
		>
			{!supported && (
				<StatusIndicator type="info" className="mb-3 flex">
					Previews are created for GitHub pull requests; this application's
					source isn't GitHub.
				</StatusIndicator>
			)}
			<KeyValueGrid
				columns={4}
				items={[
					{
						label: "Status",
						value: active ? (
							<StatusIndicator type="success">On</StatusIndicator>
						) : (
							<StatusIndicator type="stopped">Off</StatusIndicator>
						),
					},
					{
						label: "Domain pattern",
						value: application.previewWildcard ? (
							<code className="break-all font-mono text-xs">
								{application.previewWildcard}
							</code>
						) : null,
						hint: "Each preview gets its own subdomain.",
					},
					{
						label: "Container port",
						value: application.previewPort,
					},
					{
						label: "Protocol",
						value: application.previewHttps ? "HTTPS" : "HTTP",
					},
					{
						label: "Limit",
						value: application.previewLimit
							? `${application.previewLimit} at a time`
							: null,
						hint: "Pull requests past the limit don't get a preview.",
					},
					{
						label: "Opened by",
						value: application.previewRequireCollaboratorPermissions
							? "Repository collaborators only"
							: "Anyone who opens a pull request",
					},
				]}
			/>
		</Container>
	);
};

export const PreviewDeploymentsPanel = ({
	application,
}: {
	application: Application;
}) => {
	const { applicationId, serverId } = application;
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canDeploy = !!permissions?.deployment.create;
	const canDelete = !!permissions?.deployment.cancel;
	const canConfigure = !!permissions?.service.create;
	const canReadLogs = !!permissions?.logs.read;

	const {
		data: previews = [],
		isPending,
		refetch,
	} = api.previewDeployment.all.useQuery(
		{ applicationId },
		{
			enabled: !!application.isPreviewDeploymentsActive,
			refetchInterval: (query) =>
				query.state.data?.some((p) => p.previewStatus === "running")
					? 2000
					: 15000,
		},
	);
	const redeploy = api.previewDeployment.redeploy.useMutation();
	const remove = api.previewDeployment.delete.useMutation();

	const [selectedId, setSelectedId] = useState<string | null>(null);
	const selected = previews.find((p) => p.previewDeploymentId === selectedId);

	const run = async (
		action: () => Promise<unknown>,
		success: string,
		failure: string,
	) => {
		try {
			await action();
			notify("success", { header: success });
			await refetch();
		} catch (error) {
			notify("error", { header: failure, content: errorMessage(error) });
		}
	};

	const columns: ResourceColumn<Preview>[] = [
		{
			id: "pullRequest",
			header: "Pull request",
			isRowHeader: true,
			sortValue: (p) => Number(p.pullRequestNumber) || 0,
			cell: (p) => (
				<div className="min-w-0 max-w-md">
					<a
						href={p.pullRequestURL}
						target="_blank"
						rel="noreferrer"
						className="line-clamp-2 text-primary hover:underline"
					>
						#{p.pullRequestNumber} {p.pullRequestTitle}
					</a>
					<code className="font-mono text-xs text-muted-foreground">
						{p.branch}
					</code>
				</div>
			),
		},
		{
			id: "status",
			header: "Status",
			cell: (p) => {
				const status = DEPLOY_STATUS[p.previewStatus];
				return (
					<StatusIndicator type={status.type}>{status.label}</StatusIndicator>
				);
			},
		},
		{
			id: "url",
			header: "URL",
			cell: (p) => {
				const url = previewUrl(p);
				return url ? (
					<a
						href={url}
						target="_blank"
						rel="noreferrer"
						className="inline-flex items-center gap-1 break-all text-primary hover:underline"
					>
						{p.domain?.host}
						<ExternalLink aria-hidden className="size-3 shrink-0" />
					</a>
				) : null;
			},
		},
		{
			id: "created",
			header: "Created",
			sortValue: (p) => new Date(p.createdAt).getTime(),
			cell: (p) => <DateTooltip date={p.createdAt} />,
		},
	];

	return (
		<div className="flex flex-col gap-4">
			<SettingsSummary application={application} canConfigure={canConfigure} />
			{application.isPreviewDeploymentsActive && (
				<Container
					disableContentPadding
					header={
						<ContainerHeader
							title="Previews"
							counter={previews.length}
							actions={
								<>
									{selected && canReadLogs && (
										<ShowModalLogs
											appName={selected.appName}
											serverId={serverId || ""}
										>
											<Button variant="outline" size="sm">
												Logs
											</Button>
										</ShowModalLogs>
									)}
									{selected && (
										<ShowDeploymentsModal
											id={selected.previewDeploymentId}
											type="previewDeployment"
											serverId={serverId || ""}
										>
											<Button variant="outline" size="sm">
												Deployments
											</Button>
										</ShowDeploymentsModal>
									)}
									<DropdownMenu>
										<DropdownMenuTrigger asChild>
											<Button variant="outline" size="sm" disabled={!selected}>
												Actions
												<ChevronDown className="opacity-70" />
											</Button>
										</DropdownMenuTrigger>
										{selected && (
											<DropdownMenuContent align="end" className="w-56">
												{canDeploy && (
													<DialogAction
														title="Rebuild this preview?"
														description="Builds again from the code already downloaded, without fetching new commits."
														type="default"
														onClick={() =>
															run(
																() =>
																	redeploy.mutateAsync({
																		previewDeploymentId:
																			selected.previewDeploymentId,
																	}),
																"Preview rebuild started",
																"Couldn't rebuild the preview",
															)
														}
													>
														<DropdownMenuItem onSelect={keepMenuOpen}>
															Rebuild
														</DropdownMenuItem>
													</DialogAction>
												)}
												{canConfigure && (
													<AddPreviewDomain
														previewDeploymentId={selected.previewDeploymentId}
														domainId={selected.domain?.domainId}
													>
														<DropdownMenuItem onSelect={keepMenuOpen}>
															Edit domain
														</DropdownMenuItem>
													</AddPreviewDomain>
												)}
												{canDelete && (
													<>
														<DropdownMenuSeparator />
														<DialogAction
															title="Delete this preview?"
															description="Its containers and domain are removed. A new push to the pull request creates it again."
															type="destructive"
															onClick={async () => {
																await run(
																	() =>
																		remove.mutateAsync({
																			previewDeploymentId:
																				selected.previewDeploymentId,
																		}),
																	"Preview deleted",
																	"Couldn't delete the preview",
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
													</>
												)}
											</DropdownMenuContent>
										)}
									</DropdownMenu>
								</>
							}
						/>
					}
				>
					<ResourceTable
						tableId="application-previews"
						ariaLabel="Previews"
						items={previews}
						columns={columns}
						getRowId={(p) => p.previewDeploymentId}
						loading={isPending}
						selection={{
							mode: "single",
							selectedId,
							onChange: setSelectedId,
						}}
						defaultSort={{ columnId: "created", desc: true }}
						empty={
							<div className="flex flex-col items-center gap-1 py-6 text-sm">
								<span className="font-bold">No previews</span>
								<span className="text-muted-foreground">
									Open a pull request to create one.
								</span>
							</div>
						}
					/>
				</Container>
			)}
		</div>
	);
};
