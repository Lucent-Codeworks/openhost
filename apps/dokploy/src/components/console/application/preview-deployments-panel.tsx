import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { ShowDeploymentsModal } from "~/components/dashboard/application/deployments/show-deployments-modal";
import { AddPreviewDomain } from "~/components/dashboard/application/preview-deployments/add-preview-domain";
import { ShowPreviewSettings } from "~/components/dashboard/application/preview-deployments/show-preview-settings";
import { ShowModalLogs } from "~/components/dashboard/settings/web-server/show-modal-logs";
import { DateTooltip } from "~/components/shared/date-tooltip";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";
import { KeyValueGrid } from "../key-value-grid";
import { notify } from "../notify";
import { type ResourceColumn, ResourceTable } from "../resource-table";
import { DEPLOY_STATUS } from "../service-status";
import { StatusIndicator } from "../status-indicator";

type Application = RouterOutputs["application"]["one"];
type Preview = RouterOutputs["previewDeployment"]["all"][number];

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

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

	const [settingsOpen, setSettingsOpen] = useState(false);

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="A separate deployment for each open pull request, removed when the pull request closes."
					actions={
						canConfigure && (
							<Button onClick={() => setSettingsOpen(true)}>
								{active ? "Edit settings" : "Set up previews"}
							</Button>
						)
					}
				>
					Preview deployments
				</Header>
			}
		>
			{canConfigure && (
				<ShowPreviewSettings
					applicationId={application.applicationId}
					open={settingsOpen}
					onOpenChange={setSettingsOpen}
				/>
			)}
			{!supported && (
				<Box margin={{ bottom: "m" }}>
					<Alert type="info">
						Previews are created for GitHub pull requests; this application's
						source isn't GitHub.
					</Alert>
				</Box>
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
							<Box variant="code">{application.previewWildcard}</Box>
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
	const [dialog, setDialog] = useState<
		"logs" | "deployments" | "rebuild" | "domain" | "delete" | null
	>(null);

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
				<SpaceBetween size="xxxs">
					<Link href={p.pullRequestURL} external>
						#{p.pullRequestNumber} {p.pullRequestTitle}
					</Link>
					<Box variant="code" color="text-status-inactive">
						{p.branch}
					</Box>
				</SpaceBetween>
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
					<Link href={url} external>
						{p.domain?.host}
					</Link>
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

	const previewId = selected?.previewDeploymentId ?? "";
	const dialogProps = (name: NonNullable<typeof dialog>) => ({
		open: dialog === name,
		onOpenChange: (open: boolean) => setDialog(open ? name : null),
	});

	return (
		<SpaceBetween size="l">
			<SettingsSummary application={application} canConfigure={canConfigure} />
			{application.isPreviewDeploymentsActive && (
				<ResourceTable
					tableId="application-previews"
					ariaLabel="Previews"
					variant="container"
					header={
						<Header
							counter={`(${previews.length})`}
							actions={
								<ButtonDropdown
									disabled={!selected}
									items={[
										{ id: "logs", text: "View logs", disabled: !canReadLogs },
										{ id: "deployments", text: "View deployments" },
										{ id: "rebuild", text: "Rebuild", disabled: !canDeploy },
										{
											id: "domain",
											text: "Edit domain",
											disabled: !canConfigure,
										},
										{ id: "delete", text: "Delete", disabled: !canDelete },
									]}
									onItemClick={({ detail }) =>
										setDialog(detail.id as NonNullable<typeof dialog>)
									}
								>
									Actions
								</ButtonDropdown>
							}
						>
							Previews
						</Header>
					}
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
						<Box textAlign="center" color="inherit">
							<b>No previews</b>
							<Box variant="p" color="inherit">
								Open a pull request to create one.
							</Box>
						</Box>
					}
				/>
			)}
			{selected && (
				<>
					<ShowModalLogs
						appName={selected.appName}
						serverId={serverId || ""}
						{...dialogProps("logs")}
					/>
					<ShowDeploymentsModal
						id={previewId}
						type="previewDeployment"
						serverId={serverId || ""}
						{...dialogProps("deployments")}
					/>
					<AddPreviewDomain
						previewDeploymentId={previewId}
						domainId={selected.domain?.domainId}
						{...dialogProps("domain")}
					/>
					<DialogAction
						{...dialogProps("rebuild")}
						title="Rebuild this preview?"
						description="Builds again from the code already downloaded, without fetching new commits."
						confirmLabel="Rebuild"
						onClick={() =>
							run(
								() => redeploy.mutateAsync({ previewDeploymentId: previewId }),
								"Preview rebuild started",
								"Couldn't rebuild the preview",
							)
						}
					/>
					<DialogAction
						{...dialogProps("delete")}
						title="Delete this preview?"
						description="Its containers and domain are removed. A new push to the pull request creates it again."
						confirmLabel="Delete"
						onClick={async () => {
							await run(
								() => remove.mutateAsync({ previewDeploymentId: previewId }),
								"Preview deleted",
								"Couldn't delete the preview",
							);
							setSelectedId(null);
						}}
					/>
				</>
			)}
		</SpaceBetween>
	);
};
