import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { HandleRegistry } from "./handle-registry";
import { HandleSelfHostedRegistry } from "./handle-self-hosted-registry";

const TASK_STATUS: Record<string, StatusIndicatorProps.Type> = {
	running: "success",
	starting: "in-progress",
	preparing: "in-progress",
	assigned: "pending",
	accepted: "pending",
	pending: "pending",
	new: "pending",
	failed: "error",
	rejected: "error",
	missing: "error",
};

const SelfHostedStatus = ({ registryId }: { registryId: string }) => {
	const { data, isPending } = api.registry.selfHostedStatus.useQuery({
		registryId,
	});
	if (isPending)
		return <StatusIndicator type="loading">Checking</StatusIndicator>;
	if (!data) return "-";
	const label =
		data.state === "missing"
			? "No running task"
			: data.state.charAt(0).toUpperCase() + data.state.slice(1);
	return (
		<span title={data.message}>
			<StatusIndicator type={TASK_STATUS[data.state] ?? "warning"}>
				{label}
			</StatusIndicator>
		</span>
	);
};

export const ShowRegistry = () => {
	const { mutateAsync, isPending: isRemoving } =
		api.registry.remove.useMutation();
	const { data, isPending, refetch } = api.registry.all.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: servers } = api.server.withSSHKey.useQuery();

	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<
		"edit" | "delete" | "add" | "deploy" | null
	>(null);
	const registries = data ?? [];
	const selected = registries.find((r) => r.registryId === selectedId) ?? null;
	const selectedIsHosted = selected?.registryType === "selfHosted";
	const serverName = (serverId: string | null) =>
		serverId
			? (servers?.find((s) => s.serverId === serverId)?.name ?? "Remote server")
			: "openhost host";

	const handleDelete = async () => {
		if (!selected) return;
		try {
			await mutateAsync({ registryId: selected.registryId });
			notify("success", { header: `Deleted ${selected.registryName}` });
			setSelectedId(null);
			refetch();
		} catch {
			notify("error", { header: "Couldn't delete the registry" });
		}
	};

	return (
		<>
			<Table
				variant="full-page"
				loading={isPending}
				loadingText="Loading registries"
				items={registries}
				trackBy="registryId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.registryId ?? null)
				}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={`(${registries.length})`}
						description="Registries your servers and cluster nodes push to and pull images from."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								{permissions?.registry.delete && (
									<Button
										disabled={!selected}
										loading={isRemoving}
										onClick={() => setDialog("delete")}
									>
										Delete
									</Button>
								)}
								<Button disabled={!selected} onClick={() => setDialog("edit")}>
									Edit
								</Button>
								{permissions?.registry.create && (
									<ButtonDropdown
										variant="primary"
										items={[
											{
												id: "add",
												text: "Connect external registry",
												secondaryText:
													"Docker Hub, GHCR, ECR or any registry you already run",
											},
											{
												id: "deploy",
												text: "Deploy registry in swarm",
												secondaryText:
													"Host a private registry on one of your swarm nodes",
											},
										]}
										onItemClick={({ detail }) =>
											setDialog(detail.id as "add" | "deploy")
										}
									>
										Add registry
									</ButtonDropdown>
								)}
							</SpaceBetween>
						}
					>
						Docker registries
					</Header>
				}
				empty={
					<Box textAlign="center" color="inherit" padding="s">
						<SpaceBetween size="xs">
							<b>No registries</b>
							<Box color="inherit">Add a registry to push and pull images.</Box>
						</SpaceBetween>
					</Box>
				}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						cell: (r) => r.registryName,
						isRowHeader: true,
					},
					{
						id: "url",
						header: "URL",
						cell: (r) =>
							r.registryUrl ? <Box variant="code">{r.registryUrl}</Box> : "-",
					},
					{
						id: "type",
						header: "Type",
						cell: (r) =>
							r.registryType === "selfHosted" ? "Self-hosted" : "External",
					},
					{
						id: "location",
						header: "Location",
						cell: (r) =>
							r.registryType === "selfHosted"
								? serverName(r.swarmServerId)
								: "-",
					},
					{
						id: "status",
						header: "Status",
						cell: (r) =>
							r.registryType === "selfHosted" ? (
								<SelfHostedStatus registryId={r.registryId} />
							) : (
								"-"
							),
					},
					{ id: "username", header: "Username", cell: (r) => r.username },
					{
						id: "prefix",
						header: "Image prefix",
						cell: (r) => r.imagePrefix || "-",
					},
				]}
			/>
			{selected && !selectedIsHosted && (
				<HandleRegistry
					registryId={selected.registryId}
					open={dialog === "edit"}
					onOpenChange={(open) => setDialog(open ? "edit" : null)}
				/>
			)}
			{selected && selectedIsHosted && (
				<HandleSelfHostedRegistry
					registryId={selected.registryId}
					open={dialog === "edit"}
					onOpenChange={(open) => setDialog(open ? "edit" : null)}
				/>
			)}
			<HandleRegistry
				open={dialog === "add"}
				onOpenChange={(open) => setDialog(open ? "add" : null)}
			/>
			<HandleSelfHostedRegistry
				open={dialog === "deploy"}
				onOpenChange={(open) => setDialog(open ? "deploy" : null)}
			/>
			<DialogAction
				open={dialog === "delete"}
				onOpenChange={(open) => setDialog(open ? "delete" : null)}
				title="Delete registry"
				confirmLabel="Delete"
				description={
					selectedIsHosted
						? `Delete ${selected?.registryName ?? ""}? Its swarm service and route are removed. The image data volume stays on the node until you remove it.`
						: `Delete the ${selected?.registryName ?? ""} registry configuration?`
				}
				onClick={handleDelete}
			/>
		</>
	);
};
