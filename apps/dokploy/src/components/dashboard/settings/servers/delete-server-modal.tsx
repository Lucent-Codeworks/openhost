import Box from "@cloudscape-design/components/box";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";
import { ServerServicesList, useServerServices } from "./server-services-list";

interface Props {
	serverId: string;
	serverName: string;
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const DeleteServerModal = ({
	serverId,
	serverName,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const utils = api.useUtils();

	const { services, isLoading, deletingId, deleteService } = useServerServices(
		serverId,
		visible,
	);
	const { mutateAsync: deleteServer, isPending } =
		api.server.remove.useMutation();

	const count = services?.length ?? 0;
	const canDelete = !isLoading && count === 0;

	const handleDelete = async () => {
		try {
			const result = await deleteServer({ serverId });
			notify("success", { header: `Deleted server ${serverName}` });
			if (result?.vectorAgentRemovalWarning) {
				notify("warning", {
					header: "Couldn't remove the logs and metrics agent",
					content: `The host was unreachable, so the Vector agent may still be running: ${result.vectorAgentRemovalWarning}`,
				});
			}
			setVisible(false);
			utils.server.all.invalidate();
		} catch (error) {
			notify("error", {
				header: "Couldn't delete the server",
				content: (error as Error).message,
			});
		}
	};

	return (
		<>
			{children && (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				header={`Delete ${serverName}?`}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Delete"
						onPrimary={handleDelete}
						loading={isPending}
						disabled={!canDelete}
					/>
				}
			>
				<SpaceBetween size="m">
					<Box>
						This permanently deletes <b>{serverName}</b> and all of its data.
					</Box>
					{isLoading ? (
						<StatusIndicator type="loading">
							Checking services...
						</StatusIndicator>
					) : count === 0 ? (
						<AlertBlock type="info">
							No services run on this server, so it can be deleted safely.
						</AlertBlock>
					) : (
						<>
							<AlertBlock type="warning">
								{count} service{count === 1 ? "" : "s"} still run on this
								server. Delete {count === 1 ? "it" : "them"} first.
							</AlertBlock>
							<ServerServicesList
								services={services ?? []}
								deletingId={deletingId}
								onDelete={deleteService}
							/>
						</>
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};
