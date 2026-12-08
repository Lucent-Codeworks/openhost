import Box from "@cloudscape-design/components/box";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { RelativeTime } from "~/components/console/shared/relative-time";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { AddNode } from "./add-node";
import { ShowNodeData } from "./show-node-data";

interface Props {
	serverId?: string;
}

export const ShowNodes = ({ serverId }: Props) => {
	const { data, isPending, refetch } = api.cluster.getNodes.useQuery({
		serverId,
	});
	const { data: registry } = api.registry.all.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { mutateAsync: deleteNode } = api.cluster.removeWorker.useMutation();

	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"config" | "delete" | null>(null);

	const nodes = data ?? [];
	const selected = nodes.find((n) => n.ID === selectedId) ?? null;
	const hasRegistry = !!registry?.length;

	const handleDelete = async () => {
		if (!selected) return;
		try {
			await deleteNode({ nodeId: selected.ID, serverId });
			notify("success", { header: "Node removed" });
			setSelectedId(null);
			refetch();
		} catch {
			notify("error", { header: "Couldn't remove the node" });
		}
	};

	if (!hasRegistry && !isPending) {
		return (
			<Box textAlign="center" padding={{ vertical: "xxl" }}>
				<SpaceBetween size="xs">
					<Box variant="h3">Add a registry first</Box>
					<Box color="text-body-secondary">
						Nodes pull images from a registry such as Docker Hub or DigitalOcean
						Registry. Configure at least one to add nodes to the cluster.
					</Box>
				</SpaceBetween>
			</Box>
		);
	}

	return (
		<>
			<Table
				variant="container"
				loading={isPending}
				loadingText="Loading nodes"
				items={nodes}
				trackBy="ID"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.ID ?? null)
				}
				header={
					<Header
						counter={`(${nodes.length})`}
						description="Managers and workers in this Docker Swarm cluster."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<ButtonDropdown
									disabled={!selected}
									items={[
										{ id: "config", text: "View configuration" },
										{
											id: "delete",
											text: "Remove",
											disabled:
												!!selected?.ManagerStatus?.Leader ||
												!permissions?.server.delete,
											disabledReason: selected?.ManagerStatus?.Leader
												? "The leader node can't be removed."
												: undefined,
										},
									]}
									onItemClick={({ detail }) =>
										setDialog(detail.id as "config" | "delete")
									}
								>
									Actions
								</ButtonDropdown>
								{permissions?.server.create && <AddNode serverId={serverId} />}
							</SpaceBetween>
						}
					>
						Nodes
					</Header>
				}
				empty={
					<Box textAlign="center" color="inherit" padding="s">
						No nodes
					</Box>
				}
				columnDefinitions={[
					{
						id: "hostname",
						header: "Hostname",
						cell: (n) => n.Description.Hostname,
						isRowHeader: true,
					},
					{
						id: "status",
						header: "Status",
						cell: (n) => (
							<StatusIndicator
								type={n.Status.State === "ready" ? "success" : "stopped"}
							>
								{n.Status.State}
							</StatusIndicator>
						),
					},
					{
						id: "role",
						header: "Role",
						cell: (n) =>
							n.ManagerStatus?.Leader ? `${n.Spec.Role} (leader)` : n.Spec.Role,
					},
					{
						id: "availability",
						header: "Availability",
						cell: (n) => n.Spec.Availability,
					},
					{
						id: "engine",
						header: "Engine",
						cell: (n) => n.Description.Engine.EngineVersion,
					},
					{
						id: "created",
						header: "Created",
						cell: (n) => <RelativeTime date={n.CreatedAt} />,
					},
				]}
			/>
			<ShowNodeData
				data={selected}
				open={dialog === "config"}
				onOpenChange={(open) => setDialog(open ? "config" : null)}
			/>
			<DialogAction
				open={dialog === "delete"}
				onOpenChange={(open) => setDialog(open ? "delete" : null)}
				title="Remove node"
				confirmLabel="Remove"
				description={`Remove ${selected?.Description.Hostname ?? "this node"} from the cluster?`}
				onClick={handleDelete}
			/>
		</>
	);
};
