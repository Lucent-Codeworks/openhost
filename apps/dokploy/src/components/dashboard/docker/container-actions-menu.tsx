import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import Spinner from "@cloudscape-design/components/spinner";
import { lazy, Suspense, useState } from "react";
import { notify } from "~/components/console/notify";
import { ShowContainerConfig } from "~/components/dashboard/docker/config/show-container-config";
import { FilesExplorerModal } from "~/components/dashboard/docker/files/files-explorer-modal";
import { ShowContainerMounts } from "~/components/dashboard/docker/mounts/show-container-mounts";
import { ShowContainerNetworks } from "~/components/dashboard/docker/networks/show-container-networks";
import { DockerTerminalModal } from "~/components/dashboard/docker/terminal/docker-terminal-modal";
import { UploadFileModal } from "~/components/dashboard/docker/upload/upload-file-modal";
import { ModalFooter } from "~/components/kit/modal-footer";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

const DockerLogsId = lazy(() =>
	import("~/components/dashboard/docker/logs/docker-logs-id").then((e) => ({
		default: e.DockerLogsId,
	})),
);

type ContainerAction = "restart" | "start" | "stop" | "kill";
type Dialog =
	| "logs"
	| "config"
	| "mounts"
	| "networks"
	| "terminal"
	| "files"
	| "upload"
	| "remove"
	| null;

const PAST: Record<ContainerAction, string> = {
	restart: "restarted",
	start: "started",
	stop: "stopped",
	kill: "killed",
};

export const ContainerActionsMenu = ({
	container,
	serverId,
	serviceId,
	onActionComplete,
	extended,
}: {
	container: { containerId: string; name: string };
	serverId?: string;
	serviceId?: string;
	onActionComplete: () => void;
	/** Adds file browsing, upload, copy ID and remove, for the containers page. */
	extended?: boolean;
}) => {
	const [dialog, setDialog] = useState<Dialog>(null);
	const [actionLoading, setActionLoading] = useState<ContainerAction | null>(
		null,
	);

	const mutations = {
		restart: api.docker.restartContainer.useMutation(),
		start: api.docker.startContainer.useMutation(),
		stop: api.docker.stopContainer.useMutation(),
		kill: api.docker.killContainer.useMutation(),
	};
	const remove = api.docker.removeContainer.useMutation();

	const handleAction = async (action: ContainerAction) => {
		setActionLoading(action);
		try {
			await mutations[action].mutateAsync({
				containerId: container.containerId,
				serverId,
			});
			notify("success", { header: `${container.name} ${PAST[action]}` });
			onActionComplete();
		} catch (error) {
			notify("error", {
				header: `Couldn't ${action} ${container.name}`,
				content: error instanceof Error ? error.message : "Unknown error",
			});
		} finally {
			setActionLoading(null);
		}
	};

	if (!container.containerId) return null;

	const close = (open: boolean) => !open && setDialog(null);
	const busy = actionLoading !== null;

	return (
		<>
			<ButtonDropdown
				variant="icon"
				ariaLabel={`Actions for ${container.name}`}
				loading={busy}
				expandToViewport
				items={[
					{
						id: "inspect",
						text: "Inspect",
						items: [
							{ id: "logs", text: "View logs" },
							{ id: "config", text: "View config" },
							{ id: "mounts", text: "View mounts" },
							{ id: "networks", text: "View networks" },
							{ id: "terminal", text: "Terminal" },
							...(extended
								? [
										{ id: "files", text: "Browse files" },
										{ id: "upload", text: "Upload file" },
										{ id: "copy", text: "Copy container ID" },
									]
								: []),
						],
					},
					{
						id: "lifecycle",
						text: "Lifecycle",
						items: [
							{ id: "restart", text: "Restart", disabled: busy },
							{ id: "start", text: "Start", disabled: busy },
							{ id: "stop", text: "Stop", disabled: busy },
							{ id: "kill", text: "Kill", disabled: busy },
							...(extended
								? [{ id: "remove", text: "Remove", disabled: busy }]
								: []),
						],
					},
				]}
				onItemClick={({ detail }) => {
					if (detail.id in PAST)
						void handleAction(detail.id as ContainerAction);
					else if (detail.id === "copy")
						void navigator.clipboard
							.writeText(container.containerId)
							.then(() => notify("success", { header: "Container ID copied" }));
					else setDialog(detail.id as Dialog);
				}}
			/>
			<Modal
				visible={dialog === "logs"}
				onDismiss={() => setDialog(null)}
				size="max"
				header={<Header description={container.name}>Container logs</Header>}
				footer={
					<ModalFooter onCancel={() => setDialog(null)} cancelLabel="Close" />
				}
			>
				{dialog === "logs" && (
					<Suspense fallback={<Spinner />}>
						<DockerLogsId
							containerId={container.containerId}
							serverId={serverId}
							runType="native"
							serviceId={serviceId}
						/>
					</Suspense>
				)}
			</Modal>
			<ShowContainerConfig
				containerId={container.containerId}
				serverId={serverId}
				open={dialog === "config"}
				onOpenChange={close}
			/>
			<ShowContainerMounts
				containerId={container.containerId}
				serverId={serverId}
				open={dialog === "mounts"}
				onOpenChange={close}
			/>
			<ShowContainerNetworks
				containerId={container.containerId}
				serverId={serverId}
				open={dialog === "networks"}
				onOpenChange={close}
			/>
			<DockerTerminalModal
				containerId={container.containerId}
				containerName={container.name}
				serverId={serverId}
				serviceId={serviceId}
				open={dialog === "terminal"}
				onOpenChange={close}
			/>
			{extended && (
				<>
					<FilesExplorerModal
						containerId={container.containerId}
						serverId={serverId}
						open={dialog === "files"}
						onOpenChange={close}
					/>
					<UploadFileModal
						containerId={container.containerId}
						serverId={serverId}
						open={dialog === "upload"}
						onOpenChange={close}
					/>
					<DialogAction
						open={dialog === "remove"}
						onOpenChange={close}
						title={`Remove ${container.name}?`}
						confirmLabel="Remove"
						description="Permanently removes the container. A running container is force-stopped first. You can't undo this."
						onClick={async () => {
							await remove
								.mutateAsync({ containerId: container.containerId, serverId })
								.then(() => {
									notify("success", { header: `${container.name} removed` });
									onActionComplete();
								})
								.catch((err) =>
									notify("error", {
										header: `Couldn't remove ${container.name}`,
										content: err.message,
									}),
								);
						}}
					/>
				</>
			)}
		</>
	);
};
