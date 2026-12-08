import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { formatDistanceToNow } from "date-fns";
import { type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { SandboxStatusBadge } from "./sandbox-status-badge";

export const formatExpiresIn = (expiresAt: Date | null, status: string) => {
	if (status !== "running" || !expiresAt) return "-";
	if (expiresAt.getTime() <= Date.now()) return "expired";
	return formatDistanceToNow(expiresAt, { addSuffix: true });
};

interface Props {
	serverId?: string;
	actions?: ReactNode;
}

export const ShowSandboxes = ({ serverId, actions }: Props) => {
	const follow = useFollow();
	const utils = api.useUtils();
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [confirmKill, setConfirmKill] = useState(false);
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: sandboxes = [], isLoading } = api.sandbox.list.useQuery(
		{ serverId: serverId ?? null },
		{ refetchInterval: 10_000 },
	);
	const { mutateAsync: kill } = api.sandbox.kill.useMutation();
	const selected = sandboxes.find((s) => s.sandboxId === selectedId);
	const canKill = !!permissions?.sandbox.create;

	return (
		<>
			<Table
				variant="container"
				loading={isLoading}
				loadingText="Loading sandboxes"
				items={sandboxes}
				trackBy="sandboxId"
				selectionType={canKill ? "single" : undefined}
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.sandboxId ?? null)
				}
				header={
					<Header
						variant="h1"
						counter={`(${sandboxes.length})`}
						description="Ephemeral containers for agents and automations."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								{canKill && (
									<Button
										disabled={selected?.status !== "running"}
										onClick={() => setConfirmKill(true)}
									>
										Kill
									</Button>
								)}
								{actions}
							</SpaceBetween>
						}
					>
						Sandboxes
					</Header>
				}
				empty={
					<Box textAlign="center" color="inherit" padding="l">
						<b>No sandboxes</b>
						<Box variant="p" color="inherit">
							Create one here or through the API.
						</Box>
					</Box>
				}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						isRowHeader: true,
						cell: (s) => (
							<Link
								href={`/dashboard/sandboxes/${s.sandboxId}`}
								onFollow={follow}
							>
								{s.name}
							</Link>
						),
					},
					{
						id: "image",
						header: "Image",
						cell: (s) => <span className="font-mono">{s.image}</span>,
					},
					{
						id: "status",
						header: "Status",
						cell: (s) => <SandboxStatusBadge status={s.status} />,
					},
					{
						id: "resources",
						header: "CPU / RAM",
						cell: (s) => `${s.cpu} vCPU / ${s.memoryMb} MB`,
					},
					{
						id: "expires",
						header: "Expires",
						cell: (s) => formatExpiresIn(s.expiresAt, s.status),
					},
					{
						id: "created",
						header: "Created",
						cell: (s) => new Date(s.createdAt).toLocaleString(),
					},
				]}
			/>
			{selected && (
				<DialogAction
					open={confirmKill}
					onOpenChange={setConfirmKill}
					title="Kill sandbox?"
					confirmLabel="Kill"
					description={`The container for ${selected.name} is stopped and removed.`}
					onClick={async () => {
						await kill({ sandboxId: selected.sandboxId })
							.then(() => {
								notify("success", { header: "Sandbox killed" });
								utils.sandbox.list.invalidate();
							})
							.catch(() =>
								notify("error", { header: "Couldn't kill the sandbox" }),
							);
					}}
				/>
			)}
		</>
	);
};
