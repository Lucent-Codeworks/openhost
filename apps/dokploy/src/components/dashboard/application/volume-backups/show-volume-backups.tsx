import Box from "@cloudscape-design/components/box";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { ShowDeploymentsModal } from "../deployments/show-deployments-modal";
import { HandleVolumeBackups } from "./handle-volume-backups";
import { RestoreVolumeBackups } from "./restore-volume-backups";

interface Props {
	id: string;
	type?: "application" | "compose";
	serverId?: string;
}

type Dialog = "runs" | "edit" | "delete" | null;

export const ShowVolumeBackups = ({
	id,
	type = "application",
	serverId,
}: Props) => {
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<Dialog>(null);
	const [running, setRunning] = useState<Set<string>>(new Set());
	const { data: volumeBackups = [], isLoading } =
		api.volumeBackups.list.useQuery(
			{ id: id || "", volumeBackupType: type },
			{ enabled: !!id },
		);
	const utils = api.useUtils();
	const { mutateAsync: deleteVolumeBackup } =
		api.volumeBackups.delete.useMutation();
	const { mutateAsync: runManually } =
		api.volumeBackups.runManually.useMutation();

	const selected = volumeBackups.find((b) => b.volumeBackupId === selectedId);
	const refresh = () =>
		utils.volumeBackups.list.invalidate({ id, volumeBackupType: type });

	const runNow = async (volumeBackupId: string) => {
		setRunning((prev) => new Set(prev).add(volumeBackupId));
		try {
			await runManually({ volumeBackupId });
			notify("success", { header: "Volume backup finished" });
			await refresh();
		} catch {
			notify("error", { header: "Error running the volume backup" });
		} finally {
			setRunning((prev) => {
				const next = new Set(prev);
				next.delete(volumeBackupId);
				return next;
			});
		}
	};

	const backupServerId = selected
		? selected.application?.serverId ||
			selected.postgres?.serverId ||
			selected.mysql?.serverId ||
			selected.mariadb?.serverId ||
			selected.mongo?.serverId ||
			selected.redis?.serverId ||
			selected.compose?.serverId ||
			undefined
		: undefined;

	return (
		<>
			<Table
				variant="container"
				loading={isLoading}
				loadingText="Loading volume backups"
				items={volumeBackups}
				trackBy="volumeBackupId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.volumeBackupId ?? null)
				}
				header={
					<Header
						counter={
							volumeBackups.length ? `(${volumeBackups.length})` : undefined
						}
						description="Back up Docker volumes to a destination on a schedule."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<ButtonDropdown
									disabled={!selected}
									items={[
										{ id: "run", text: "Run now" },
										{ id: "runs", text: "View runs" },
										{ id: "edit", text: "Edit" },
										{ id: "delete", text: "Delete" },
									]}
									onItemClick={({ detail }) => {
										if (detail.id === "run") {
											if (selected) runNow(selected.volumeBackupId);
										} else setDialog(detail.id as Dialog);
									}}
								>
									Actions
								</ButtonDropdown>
								<RestoreVolumeBackups id={id} type={type} serverId={serverId} />
								<HandleVolumeBackups id={id} volumeBackupType={type} />
							</SpaceBetween>
						}
					>
						Volume backups
					</Header>
				}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						isRowHeader: true,
						cell: (b) => b.name,
					},
					{
						id: "volume",
						header: "Volume",
						cell: (b) => <span className="font-mono">{b.volumeName}</span>,
					},
					{
						id: "schedule",
						header: "Schedule",
						cell: (b) => <span className="font-mono">{b.cronExpression}</span>,
					},
					{
						id: "status",
						header: "Status",
						cell: (b) =>
							running.has(b.volumeBackupId) ? (
								<StatusIndicator type="in-progress">Running</StatusIndicator>
							) : b.enabled ? (
								<StatusIndicator type="success">Enabled</StatusIndicator>
							) : (
								<StatusIndicator type="stopped">Disabled</StatusIndicator>
							),
					},
				]}
				empty={
					<Box textAlign="center" color="inherit" padding="l">
						<b>No volume backups</b>
						<Box variant="p" color="inherit">
							Back up a volume on a schedule, or restore one from a backup.
						</Box>
					</Box>
				}
			/>
			{selected && (
				<>
					<ShowDeploymentsModal
						id={selected.volumeBackupId}
						type="volumeBackup"
						serverId={backupServerId}
						open={dialog === "runs"}
						onOpenChange={(o) => setDialog(o ? "runs" : null)}
					/>
					<HandleVolumeBackups
						id={id}
						volumeBackupId={selected.volumeBackupId}
						volumeBackupType={type}
						open={dialog === "edit"}
						onOpenChange={(o) => setDialog(o ? "edit" : null)}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(o) => setDialog(o ? "delete" : null)}
						title="Delete volume backup"
						confirmLabel="Delete"
						description={`Delete "${selected.name}"? Files already in the destination are kept.`}
						onClick={async () => {
							await deleteVolumeBackup({
								volumeBackupId: selected.volumeBackupId,
							})
								.then(() => {
									setSelectedId(null);
									refresh();
									notify("success", { header: "Volume backup deleted" });
								})
								.catch(() =>
									notify("error", {
										header: "Error deleting the volume backup",
									}),
								);
						}}
					/>
				</>
			)}
		</>
	);
};
