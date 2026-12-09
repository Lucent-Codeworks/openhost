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
import { HandleSchedules } from "./handle-schedules";

interface Props {
	id: string;
	scheduleType?: "application" | "compose" | "server" | "dokploy-server";
}

type Dialog = "runs" | "edit" | "delete" | null;

export const ShowSchedules = ({ id, scheduleType = "application" }: Props) => {
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<Dialog>(null);
	const [running, setRunning] = useState<Set<string>>(new Set());
	const {
		data: schedules = [],
		isLoading,
		refetch,
	} = api.schedule.list.useQuery(
		{ id: id || "", scheduleType },
		{ enabled: !!id },
	);
	const utils = api.useUtils();
	const { mutateAsync: deleteSchedule } = api.schedule.delete.useMutation();
	const { mutateAsync: runManually } = api.schedule.runManually.useMutation();

	const selected = schedules.find((s) => s.scheduleId === selectedId);
	const isServer =
		scheduleType === "server" || scheduleType === "dokploy-server";

	const runNow = async (scheduleId: string) => {
		setRunning((prev) => new Set(prev).add(scheduleId));
		try {
			const result = await runManually({ scheduleId });
			if (result.status === "error")
				notify("error", {
					header: "The schedule run failed",
					content: "Check its runs for the logs.",
				});
			else notify("success", { header: "Schedule ran" });
			await refetch();
		} catch {
			notify("error", { header: "Error running the schedule" });
		} finally {
			setRunning((prev) => {
				const next = new Set(prev);
				next.delete(scheduleId);
				return next;
			});
		}
	};

	return (
		<>
			<Table
				variant="container"
				loading={isLoading}
				loadingText="Loading scheduled tasks"
				items={schedules}
				trackBy="scheduleId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.scheduleId ?? null)
				}
				wrapLines
				header={
					<Header
						counter={schedules.length ? `(${schedules.length})` : undefined}
						description="Run commands or scripts automatically on a schedule."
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
											if (selected) runNow(selected.scheduleId);
										} else setDialog(detail.id as Dialog);
									}}
								>
									Actions
								</ButtonDropdown>
								<HandleSchedules id={id} scheduleType={scheduleType} />
							</SpaceBetween>
						}
					>
						Scheduled tasks
					</Header>
				}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						isRowHeader: true,
						cell: (s) => (
							<SpaceBetween size="xxxs">
								<span>{s.name}</span>
								{s.description && (
									<Box variant="small" color="text-body-secondary">
										{s.description}
									</Box>
								)}
							</SpaceBetween>
						),
					},
					{
						id: "schedule",
						header: "Schedule",
						cell: (s) => (
							<span className="font-mono">
								{s.cronExpression}
								{s.timezone ? ` (${s.timezone})` : ""}
							</span>
						),
					},
					...(isServer
						? []
						: [
								{
									id: "command",
									header: "Command",
									cell: (s: (typeof schedules)[number]) => (
										<span className="font-mono break-all">
											{s.shellType}: {s.command}
										</span>
									),
								},
							]),
					{
						id: "status",
						header: "Status",
						cell: (s) =>
							running.has(s.scheduleId) ? (
								<StatusIndicator type="in-progress">Running</StatusIndicator>
							) : s.enabled ? (
								<StatusIndicator type="success">Enabled</StatusIndicator>
							) : (
								<StatusIndicator type="stopped">Disabled</StatusIndicator>
							),
					},
				]}
				empty={
					<Box textAlign="center" color="inherit" padding="l">
						<b>No scheduled tasks</b>
						<Box variant="p" color="inherit">
							Automate recurring work such as cleanups or reports.
						</Box>
					</Box>
				}
			/>
			{selected && (
				<>
					<ShowDeploymentsModal
						id={selected.scheduleId}
						type="schedule"
						serverId={
							selected.serverId ||
							selected.application?.serverId ||
							selected.compose?.serverId ||
							undefined
						}
						open={dialog === "runs"}
						onOpenChange={(o) => setDialog(o ? "runs" : null)}
					/>
					<HandleSchedules
						id={id}
						scheduleId={selected.scheduleId}
						scheduleType={scheduleType}
						open={dialog === "edit"}
						onOpenChange={(o) => setDialog(o ? "edit" : null)}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(o) => setDialog(o ? "delete" : null)}
						title="Delete schedule"
						confirmLabel="Delete"
						description={`Delete "${selected.name}"? It won't run again.`}
						onClick={async () => {
							await deleteSchedule({ scheduleId: selected.scheduleId })
								.then(() => {
									setSelectedId(null);
									utils.schedule.list.invalidate({ id, scheduleType });
									notify("success", { header: "Schedule deleted" });
								})
								.catch(() =>
									notify("error", { header: "Error deleting the schedule" }),
								);
						}}
					/>
				</>
			)}
		</>
	);
};
