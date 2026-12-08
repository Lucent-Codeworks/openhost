import { ChevronDown, Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { ShowDeploymentsModal } from "~/components/dashboard/application/deployments/show-deployments-modal";
import { HandleSchedules } from "~/components/dashboard/application/schedules/handle-schedules";
import { HandleVolumeBackups } from "~/components/dashboard/application/volume-backups/handle-volume-backups";
import { RestoreVolumeBackups } from "~/components/dashboard/application/volume-backups/restore-volume-backups";
import { commonCronExpressions } from "~/components/kit/rhf-schedule";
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
import { FilterBar } from "../filter-bar";
import { notify } from "../notify";
import { type ResourceColumn, ResourceTable } from "../resource-table";
import { StatusIndicator } from "../status-indicator";

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

const keepMenuOpen = (event: Event) => event.preventDefault();

const CronCell = ({ expression }: { expression: string }) => {
	const preset = commonCronExpressions.find((c) => c.value === expression);
	return (
		<div>
			<code className="font-mono text-xs">{expression}</code>
			{preset && (
				<div className="text-xs text-muted-foreground">{preset.label}</div>
			)}
		</div>
	);
};

const EnabledCell = ({ enabled }: { enabled: boolean | null }) =>
	enabled ? (
		<StatusIndicator type="success">Enabled</StatusIndicator>
	) : (
		<StatusIndicator type="stopped">Disabled</StatusIndicator>
	);

type Job = { id: string; name: string; serverId?: string | null };

type JobsTableProps<T extends Job> = {
	tableId: string;
	title: string;
	noun: string;
	description: string;
	jobs: T[];
	loading: boolean;
	columns: ResourceColumn<T>[];
	historyType: "schedule" | "volumeBackup";
	canEdit: boolean;
	canRun: boolean;
	canDelete: boolean;
	/** The create dialog, given the button that opens it. */
	renderCreate: (trigger: ReactNode) => ReactNode;
	/** The edit dialog for a job, given the menu item that opens it. */
	renderEdit: (job: T, trigger: ReactNode) => ReactNode;
	onRun: (job: T) => Promise<unknown>;
	onDelete: (job: T) => Promise<unknown>;
	extraActions?: ReactNode;
};

/** Schedules and volume backups list and act on their jobs the same way. */
function JobsTable<T extends Job>({
	tableId,
	title,
	noun,
	description,
	jobs,
	loading,
	columns,
	historyType,
	canEdit,
	canRun,
	canDelete,
	renderCreate,
	renderEdit,
	onRun,
	onDelete,
	extraActions,
}: JobsTableProps<T>) {
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [query, setQuery] = useState("");
	const [running, setRunning] = useState(false);
	const selected = jobs.find((job) => job.id === selectedId);
	const filtered = jobs.filter((job) =>
		job.name.toLowerCase().includes(query.trim().toLowerCase()),
	);

	const runNow = async (job: T) => {
		setRunning(true);
		const id = notify("in-progress", { header: `Running ${job.name}` });
		try {
			await onRun(job);
			notify("success", {
				id,
				header: `${job.name} ran`,
				content: "Its output is in the run history.",
			});
		} catch (error) {
			notify("error", {
				id,
				header: `${job.name} failed`,
				content: errorMessage(error),
			});
		} finally {
			setRunning(false);
		}
	};

	return (
		<Container
			disableContentPadding
			header={
				<ContainerHeader
					title={title}
					counter={jobs.length}
					description={description}
					actions={
						<>
							{selected && (
								<ShowDeploymentsModal
									id={selected.id}
									type={historyType}
									serverId={selected.serverId ?? undefined}
								>
									<Button variant="outline" size="sm">
										Run history
									</Button>
								</ShowDeploymentsModal>
							)}
							{canRun && (
								<Button
									variant="outline"
									size="sm"
									disabled={!selected || running}
									isLoading={running}
									onClick={() => selected && void runNow(selected)}
								>
									Run now
								</Button>
							)}
							{(canEdit || canDelete || extraActions) && (
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button variant="outline" size="sm">
											Actions
											<ChevronDown className="opacity-70" />
										</Button>
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end" className="w-56">
										{selected &&
											canEdit &&
											renderEdit(
												selected,
												<DropdownMenuItem onSelect={keepMenuOpen}>
													Edit
												</DropdownMenuItem>,
											)}
										{selected && canDelete && (
											<DialogAction
												title={`Delete ${selected.name}?`}
												description={`The ${noun} stops running. Its run history is deleted too.`}
												type="destructive"
												onClick={async () => {
													try {
														await onDelete(selected);
														setSelectedId(null);
														notify("success", {
															header: `${selected.name} was deleted`,
														});
													} catch (error) {
														notify("error", {
															header: `Couldn't delete ${selected.name}`,
															content: errorMessage(error),
														});
													}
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
										{!selected && (
											<DropdownMenuItem disabled>
												Select a {noun} to edit or delete it
											</DropdownMenuItem>
										)}
										{extraActions && (
											<>
												<DropdownMenuSeparator />
												{extraActions}
											</>
										)}
									</DropdownMenuContent>
								</DropdownMenu>
							)}
							{renderCreate(
								<Button size="sm">
									<Plus aria-hidden />
									Create {noun}
								</Button>,
							)}
						</>
					}
				/>
			}
		>
			<ResourceTable
				tableId={tableId}
				ariaLabel={title}
				items={filtered}
				columns={columns}
				getRowId={(job) => job.id}
				loading={loading}
				selection={{ mode: "single", selectedId, onChange: setSelectedId }}
				defaultSort={{ columnId: "name", desc: false }}
				filter={
					<FilterBar
						query={query}
						onQueryChange={setQuery}
						placeholder={`Find ${noun}s`}
						matchCount={filtered.length}
						totalCount={jobs.length}
						onClear={() => setQuery("")}
					/>
				}
				empty={
					jobs.length === 0 ? (
						<div className="flex flex-col items-center gap-1 py-6 text-sm">
							<span className="font-bold">No {noun}s</span>
							<span className="text-muted-foreground">{description}</span>
						</div>
					) : (
						<div className="py-6 text-center text-sm text-muted-foreground">
							No {noun}s match the filter.
						</div>
					)
				}
			/>
		</Container>
	);
}

type Schedule = RouterOutputs["schedule"]["list"][number];
type ScheduleJob = Schedule & Job;

export const SchedulesPanel = ({
	applicationId,
}: {
	applicationId: string;
}) => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data = [], isPending } = api.schedule.list.useQuery({
		id: applicationId,
		scheduleType: "application",
	});
	const runManually = api.schedule.runManually.useMutation();
	const remove = api.schedule.delete.useMutation();
	const refresh = () =>
		utils.schedule.list.invalidate({
			id: applicationId,
			scheduleType: "application",
		});

	const jobs: ScheduleJob[] = data.map((s) => ({
		...s,
		id: s.scheduleId,
		serverId: s.serverId || s.application?.serverId || null,
	}));

	const columns: ResourceColumn<ScheduleJob>[] = [
		{
			id: "name",
			header: "Name",
			isRowHeader: true,
			sortValue: (s) => s.name,
			cell: (s) => (
				<div className="min-w-0 max-w-md">
					<div className="font-semibold">{s.name}</div>
					{s.description && (
						<div className="line-clamp-2 text-xs text-muted-foreground">
							{s.description}
						</div>
					)}
				</div>
			),
		},
		{
			id: "status",
			header: "Status",
			sortValue: (s) => (s.enabled ? 0 : 1),
			cell: (s) => <EnabledCell enabled={s.enabled} />,
		},
		{
			id: "schedule",
			header: "Schedule",
			cell: (s) => <CronCell expression={s.cronExpression} />,
		},
		{
			id: "command",
			header: "Command",
			cell: (s) => (
				<div className="min-w-0 max-w-md">
					<code className="line-clamp-2 break-all font-mono text-xs">
						{s.command}
					</code>
					<div className="text-xs text-muted-foreground">{s.shellType}</div>
				</div>
			),
		},
	];

	return (
		<JobsTable
			tableId="application-schedules"
			title="Scheduled tasks"
			noun="scheduled task"
			description="Commands that run inside the application's container on a cron schedule."
			jobs={jobs}
			loading={isPending}
			columns={columns}
			historyType="schedule"
			canEdit={!!permissions?.schedule.update}
			canRun={!!permissions?.schedule.create}
			canDelete={!!permissions?.schedule.delete}
			renderCreate={(trigger) =>
				permissions?.schedule.create ? (
					<HandleSchedules id={applicationId} scheduleType="application">
						{trigger}
					</HandleSchedules>
				) : null
			}
			renderEdit={(job, trigger) => (
				<HandleSchedules
					id={applicationId}
					scheduleId={job.scheduleId}
					scheduleType="application"
				>
					{trigger}
				</HandleSchedules>
			)}
			onRun={async (job) => {
				const result = await runManually.mutateAsync({
					scheduleId: job.scheduleId,
				});
				await refresh();
				if (result.status === "error") {
					throw new Error("The command exited with an error.");
				}
			}}
			onDelete={async (job) => {
				await remove.mutateAsync({ scheduleId: job.scheduleId });
				await refresh();
			}}
		/>
	);
};

type VolumeBackup = RouterOutputs["volumeBackups"]["list"][number];
type VolumeBackupJob = VolumeBackup & Job;

export const VolumeBackupsPanel = ({
	applicationId,
	serverId,
}: {
	applicationId: string;
	serverId?: string | null;
}) => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data = [], isPending } = api.volumeBackups.list.useQuery({
		id: applicationId,
		volumeBackupType: "application",
	});
	const runManually = api.volumeBackups.runManually.useMutation();
	const remove = api.volumeBackups.delete.useMutation();
	const refresh = () =>
		utils.volumeBackups.list.invalidate({
			id: applicationId,
			volumeBackupType: "application",
		});

	const jobs: VolumeBackupJob[] = data.map((b) => ({
		...b,
		id: b.volumeBackupId,
		serverId: b.application?.serverId,
	}));

	const columns: ResourceColumn<VolumeBackupJob>[] = [
		{
			id: "name",
			header: "Name",
			isRowHeader: true,
			sortValue: (b) => b.name,
			cell: (b) => <span className="font-semibold">{b.name}</span>,
		},
		{
			id: "status",
			header: "Status",
			sortValue: (b) => (b.enabled ? 0 : 1),
			cell: (b) => <EnabledCell enabled={b.enabled} />,
		},
		{
			id: "schedule",
			header: "Schedule",
			cell: (b) => <CronCell expression={b.cronExpression} />,
		},
		{
			id: "volume",
			header: "Volume",
			sortValue: (b) => b.volumeName,
			cell: (b) => (
				<code className="break-all font-mono text-xs">{b.volumeName}</code>
			),
		},
		{
			id: "retention",
			header: "Keeps",
			cell: (b) =>
				b.keepLatestCount ? `Latest ${b.keepLatestCount}` : "All backups",
		},
		{
			id: "downtime",
			header: "While backing up",
			cell: (b) => (b.turnOff ? "Stops the app" : "Keeps running"),
		},
	];

	return (
		<JobsTable
			tableId="application-volume-backups"
			title="Volume backups"
			noun="volume backup"
			description="Copies of a Docker volume, uploaded to an S3 destination on a cron schedule."
			jobs={jobs}
			loading={isPending}
			columns={columns}
			historyType="volumeBackup"
			canEdit={!!permissions?.volumeBackup.update}
			canRun={!!permissions?.volumeBackup.create}
			canDelete={!!permissions?.volumeBackup.delete}
			renderCreate={(trigger) =>
				permissions?.volumeBackup.create ? (
					<HandleVolumeBackups
						id={applicationId}
						volumeBackupType="application"
					>
						{trigger}
					</HandleVolumeBackups>
				) : null
			}
			renderEdit={(job, trigger) => (
				<HandleVolumeBackups
					id={applicationId}
					volumeBackupId={job.volumeBackupId}
					volumeBackupType="application"
				>
					{trigger}
				</HandleVolumeBackups>
			)}
			onRun={async (job) => {
				await runManually.mutateAsync({ volumeBackupId: job.volumeBackupId });
				await refresh();
			}}
			onDelete={async (job) => {
				await remove.mutateAsync({ volumeBackupId: job.volumeBackupId });
				await refresh();
			}}
			extraActions={
				permissions?.volumeBackup.restore ? (
					<RestoreVolumeBackups
						id={applicationId}
						type="application"
						serverId={serverId ?? undefined}
						trigger={
							<DropdownMenuItem onSelect={keepMenuOpen}>
								Restore from a backup
							</DropdownMenuItem>
						}
					/>
				) : undefined
			}
		/>
	);
};
