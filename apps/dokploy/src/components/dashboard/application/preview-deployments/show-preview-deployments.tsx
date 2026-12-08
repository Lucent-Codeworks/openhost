import Box from "@cloudscape-design/components/box";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DateTooltip } from "~/components/shared/date-tooltip";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { ShowModalLogs } from "../../settings/web-server/show-modal-logs";
import { ShowDeploymentsModal } from "../deployments/show-deployments-modal";
import { AddPreviewDomain } from "./add-preview-domain";
import { ShowPreviewSettings } from "./show-preview-settings";

interface Props {
	applicationId: string;
}

type Dialog = "logs" | "deployments" | "rebuild" | "domain" | "delete" | null;

const STATUS = {
	done: { type: "success", label: "Running" },
	running: { type: "in-progress", label: "Deploying" },
	error: { type: "error", label: "Failed" },
	idle: { type: "stopped", label: "Idle" },
} as const;

export const ShowPreviewDeployments = ({ applicationId }: Props) => {
	const { data } = api.application.one.useQuery({ applicationId });
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<Dialog>(null);
	const { mutateAsync: deletePreview } =
		api.previewDeployment.delete.useMutation();
	const { mutateAsync: redeployPreview } =
		api.previewDeployment.redeploy.useMutation();
	const {
		data: previews = [],
		refetch,
		isLoading,
	} = api.previewDeployment.all.useQuery(
		{ applicationId },
		{ enabled: !!applicationId, refetchInterval: 2000 },
	);

	const selected = previews.find((p) => p.previewDeploymentId === selectedId);
	const urlOf = (p: (typeof previews)[number]) =>
		p.domain
			? `${p.domain.https ? "https" : "http"}://${p.domain.host}${p.domain.path || "/"}`
			: null;

	if (data && !data.isPreviewDeploymentsActive) {
		return (
			<Container
				header={
					<Header
						variant="h2"
						actions={<ShowPreviewSettings applicationId={applicationId} />}
					>
						Preview deployments
					</Header>
				}
			>
				<Box textAlign="center" color="text-body-secondary" padding="l">
					Preview deployments are off. Turn them on to deploy every pull request
					to its own URL.
				</Box>
			</Container>
		);
	}

	return (
		<>
			<Table
				variant="container"
				loading={isLoading}
				loadingText="Loading preview deployments"
				items={previews}
				trackBy="previewDeploymentId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.previewDeploymentId ?? null)
				}
				wrapLines
				header={
					<Header
						counter={previews.length ? `(${previews.length})` : undefined}
						description="Each pull request gets its own deployment and URL to test before merging."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<ShowPreviewSettings applicationId={applicationId} />
								<ButtonDropdown
									disabled={!selected}
									items={[
										{ id: "logs", text: "Container logs" },
										{ id: "deployments", text: "Deployments" },
										{
											id: "rebuild",
											text: "Rebuild",
											disabled: selected?.previewStatus === "running",
										},
										{ id: "domain", text: "Edit domain" },
										{ id: "delete", text: "Delete" },
									]}
									onItemClick={({ detail }) => setDialog(detail.id as Dialog)}
								>
									Actions
								</ButtonDropdown>
							</SpaceBetween>
						}
					>
						Preview deployments
					</Header>
				}
				columnDefinitions={[
					{
						id: "pr",
						header: "Pull request",
						isRowHeader: true,
						cell: (p) => (
							<Link href={p.pullRequestURL} external>
								{p.pullRequestTitle}
							</Link>
						),
					},
					{
						id: "branch",
						header: "Branch",
						cell: (p) => <span className="font-mono">{p.branch}</span>,
					},
					{
						id: "url",
						header: "URL",
						cell: (p) => {
							const url = urlOf(p);
							return url ? (
								<Link href={url} external>
									{url}
								</Link>
							) : (
								"-"
							);
						},
					},
					{
						id: "status",
						header: "Status",
						cell: (p) => {
							const s =
								STATUS[(p.previewStatus ?? "idle") as keyof typeof STATUS] ??
								STATUS.idle;
							return <StatusIndicator type={s.type}>{s.label}</StatusIndicator>;
						},
					},
					{
						id: "created",
						header: "Created",
						cell: (p) => <DateTooltip date={p.createdAt} />,
					},
				]}
				empty={
					<Box textAlign="center" color="inherit" padding="l">
						<b>No preview deployments</b>
						<Box variant="p" color="inherit">
							They appear here when a pull request is opened.
						</Box>
					</Box>
				}
			/>
			{selected && (
				<>
					<ShowModalLogs
						appName={selected.appName}
						serverId={data?.serverId || ""}
						open={dialog === "logs"}
						onOpenChange={(o) => setDialog(o ? "logs" : null)}
					/>
					<ShowDeploymentsModal
						id={selected.previewDeploymentId}
						type="previewDeployment"
						serverId={data?.serverId || ""}
						open={dialog === "deployments"}
						onOpenChange={(o) => setDialog(o ? "deployments" : null)}
					/>
					<AddPreviewDomain
						previewDeploymentId={selected.previewDeploymentId}
						domainId={selected.domain?.domainId}
						open={dialog === "domain"}
						onOpenChange={(o) => setDialog(o ? "domain" : null)}
					/>
					<DialogAction
						open={dialog === "rebuild"}
						onOpenChange={(o) => setDialog(o ? "rebuild" : null)}
						title="Rebuild preview deployment"
						confirmLabel="Rebuild"
						description="Rebuilds from the code already on the server, without pulling new changes."
						onClick={async () => {
							await redeployPreview({
								previewDeploymentId: selected.previewDeploymentId,
							})
								.then(() => {
									notify("success", { header: "Rebuild started" });
									refetch();
								})
								.catch(() =>
									notify("error", {
										header: "Error rebuilding the preview deployment",
									}),
								);
						}}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(o) => setDialog(o ? "delete" : null)}
						title="Delete preview deployment"
						confirmLabel="Delete"
						description={`Delete the preview for "${selected.pullRequestTitle}"? Its containers and domain are removed.`}
						onClick={async () => {
							await deletePreview({
								previewDeploymentId: selected.previewDeploymentId,
							})
								.then(() => {
									setSelectedId(null);
									refetch();
									notify("success", { header: "Preview deployment deleted" });
								})
								.catch((error) =>
									notify("error", {
										header: "Error deleting the preview deployment",
										content: error.message,
									}),
								);
						}}
					/>
				</>
			)}
		</>
	);
};
