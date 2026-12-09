import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import type { ServiceType } from "../../application/advanced/show-resources";
import { ShowDeploymentsModal } from "../../application/deployments/show-deployments-modal";
import { HandleBackup } from "./handle-backup";
import { RestoreBackup } from "./restore-backup";
import { ShowBackupFiles } from "./show-backup-files";

interface Props {
	id: string;
	databaseType?: Exclude<ServiceType, "application" | "redis"> | "web-server";
	backupType?: "database" | "compose";
}

type Dialog = "runs" | "files" | "edit" | "delete" | null;

export const ShowBackups = ({
	id,
	databaseType,
	backupType = "database",
}: Props) => {
	const navigate = useNavigate();
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<Dialog>(null);
	const [running, setRunning] = useState<Set<string>>(new Set());
	const queryMap =
		backupType === "database"
			? {
					mariadb: () =>
						api.mariadb.one.useQuery({ mariadbId: id }, { enabled: !!id }),
					mongo: () =>
						api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id }),
					mysql: () =>
						api.mysql.one.useQuery({ mysqlId: id }, { enabled: !!id }),
					postgres: () =>
						api.postgres.one.useQuery({ postgresId: id }, { enabled: !!id }),
					libsql: () =>
						api.libsql.one.useQuery({ libsqlId: id }, { enabled: !!id }),
					"web-server": () => api.user.getBackups.useQuery(),
				}
			: {
					compose: () =>
						api.compose.one.useQuery({ composeId: id }, { enabled: !!id }),
				};
	const { data: destinations } = api.destination.all.useQuery();
	const key = backupType === "database" ? databaseType : "compose";
	const query = queryMap[key as keyof typeof queryMap];
	const {
		data: source,
		refetch,
		isLoading,
	} = query
		? query()
		: api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id });

	const mutationMap =
		backupType === "database"
			? {
					mariadb: api.backup.manualBackupMariadb.useMutation(),
					mongo: api.backup.manualBackupMongo.useMutation(),
					mysql: api.backup.manualBackupMySql.useMutation(),
					postgres: api.backup.manualBackupPostgres.useMutation(),
					libsql: api.backup.manualBackupLibsql.useMutation(),
					"web-server": api.backup.manualBackupWebServer.useMutation(),
				}
			: {
					compose: api.backup.manualBackupCompose.useMutation(),
				};

	const mutation = mutationMap[key as keyof typeof mutationMap];

	const { mutateAsync: manualBackup } = mutation
		? mutation
		: api.backup.manualBackupMongo.useMutation();

	const { mutateAsync: deleteBackup } = api.backup.remove.useMutation();

	const backups = source?.backups ?? [];
	const selected = backups.find((b) => b.backupId === selectedId);
	const serverId =
		source && "serverId" in source ? (source.serverId ?? undefined) : undefined;
	const noDestinations = destinations?.length === 0;
	// The web server keeps a single backup, so creating is only offered while there is none.
	const canCreate =
		!noDestinations && (databaseType !== "web-server" || backups.length === 0);

	const runNow = async (backupId: string) => {
		setRunning((prev) => new Set(prev).add(backupId));
		await manualBackup({ backupId })
			.then(() => notify("success", { header: "Backup finished" }))
			.catch(() => notify("error", { header: "Couldn't run the backup" }));
		setRunning((prev) => {
			const next = new Set(prev);
			next.delete(backupId);
			return next;
		});
	};

	const isCompose = backupType === "compose";

	return (
		<SpaceBetween size="m">
			{isCompose && backups.length > 0 && (
				<Alert type="info">
					Make sure the compose service is running before creating a backup.
				</Alert>
			)}
			<Table
				variant="container"
				loading={isLoading}
				loadingText="Loading backups"
				items={backups}
				trackBy="backupId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.backupId ?? null)
				}
				header={
					<Header
						counter={backups.length ? `(${backups.length})` : undefined}
						description="Back up the database to a destination on a schedule."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<ButtonDropdown
									disabled={!selected}
									loading={!!selected && running.has(selected.backupId)}
									items={[
										{ id: "run", text: "Run now" },
										{ id: "files", text: "View files" },
										{ id: "runs", text: "View runs" },
										{ id: "edit", text: "Edit" },
										{ id: "delete", text: "Delete" },
									]}
									onItemClick={({ detail }) => {
										if (detail.id === "run") {
											if (selected) runNow(selected.backupId);
										} else setDialog(detail.id as Dialog);
									}}
								>
									Actions
								</ButtonDropdown>
								{!noDestinations && (
									<RestoreBackup
										id={id}
										databaseType={databaseType}
										backupType={backupType}
										serverId={serverId}
									/>
								)}
								{canCreate && (
									<HandleBackup
										id={id}
										databaseType={databaseType}
										backupType={backupType}
										refetch={refetch}
									/>
								)}
							</SpaceBetween>
						}
					>
						Backups
					</Header>
				}
				columnDefinitions={[
					...(isCompose
						? [
								{
									id: "service",
									header: "Service",
									isRowHeader: true,
									cell: (b: (typeof backups)[number]) => b.serviceName ?? "-",
								},
								{
									id: "engine",
									header: "Engine",
									cell: (b: (typeof backups)[number]) => b.databaseType,
								},
							]
						: []),
					{
						id: "destination",
						header: "Destination",
						isRowHeader: !isCompose,
						cell: (b) => b.destination.name,
					},
					{ id: "database", header: "Database", cell: (b) => b.database },
					{
						id: "schedule",
						header: "Schedule",
						cell: (b) => <span className="font-mono">{b.schedule}</span>,
					},
					{
						id: "prefix",
						header: "Prefix",
						cell: (b) => <span className="font-mono">{b.prefix}</span>,
					},
					{
						id: "name",
						header: "Custom name",
						cell: (b) => b.customName || "-",
					},
					{
						id: "keep",
						header: "Keep latest",
						cell: (b) => b.keepLatestCount || "All",
					},
					{
						id: "status",
						header: "Status",
						cell: (b) =>
							running.has(b.backupId) ? (
								<StatusIndicator type="in-progress">Running</StatusIndicator>
							) : b.enabled ? (
								<StatusIndicator type="success">Enabled</StatusIndicator>
							) : (
								<StatusIndicator type="stopped">Disabled</StatusIndicator>
							),
					},
				]}
				empty={
					noDestinations ? (
						<Box textAlign="center" color="inherit" padding="l">
							<b>No destinations</b>
							<Box variant="p" color="inherit">
								Add an S3 destination before creating a backup.
							</Box>
							<Button
								onClick={() =>
									navigate({ to: "/dashboard/settings/destinations" })
								}
							>
								Add destination
							</Button>
						</Box>
					) : (
						<Box textAlign="center" color="inherit" padding="l">
							<b>No backups</b>
							<Box variant="p" color="inherit">
								Back up the database on a schedule, or restore one from a backup
								file.
							</Box>
						</Box>
					)
				}
			/>
			{selected && (
				<>
					<ShowDeploymentsModal
						id={selected.backupId}
						type="backup"
						serverId={serverId}
						open={dialog === "runs"}
						onOpenChange={(o) => setDialog(o ? "runs" : null)}
					/>
					<ShowBackupFiles
						backupId={selected.backupId}
						open={dialog === "files"}
						onOpenChange={(o) => setDialog(o ? "files" : null)}
					/>
					<HandleBackup
						backupId={selected.backupId}
						backupType={selected.backupType}
						databaseType={selected.databaseType}
						refetch={refetch}
						open={dialog === "edit"}
						onOpenChange={(o) => setDialog(o ? "edit" : null)}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(o) => setDialog(o ? "delete" : null)}
						title="Delete backup?"
						confirmLabel="Delete"
						description={`Delete the backup to ${selected.destination.name}? It stops running on its schedule.`}
						onClick={async () => {
							await deleteBackup({ backupId: selected.backupId })
								.then(() => {
									setSelectedId(null);
									refetch();
									notify("success", { header: "Backup deleted" });
								})
								.catch(() =>
									notify("error", { header: "Couldn't delete the backup" }),
								);
						}}
					/>
				</>
			)}
		</SpaceBetween>
	);
};
