import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { HandleRegistry } from "./handle-registry";

export const ShowRegistry = () => {
	const { mutateAsync, isPending: isRemoving } =
		api.registry.remove.useMutation();
	const { data, isPending, refetch } = api.registry.all.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();

	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
	const registries = data ?? [];
	const selected = registries.find((r) => r.registryId === selectedId) ?? null;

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
						description="Registries your servers and cluster nodes pull images from."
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
								{permissions?.registry.create && <HandleRegistry />}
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
					{ id: "username", header: "Username", cell: (r) => r.username },
					{
						id: "prefix",
						header: "Image prefix",
						cell: (r) => r.imagePrefix || "-",
					},
				]}
			/>
			{selected && (
				<HandleRegistry
					registryId={selected.registryId}
					open={dialog === "edit"}
					onOpenChange={(open) => setDialog(open ? "edit" : null)}
				/>
			)}
			<DialogAction
				open={dialog === "delete"}
				onOpenChange={(open) => setDialog(open ? "delete" : null)}
				title="Delete registry"
				confirmLabel="Delete"
				description={`Delete the ${selected?.registryName ?? ""} registry configuration?`}
				onClick={handleDelete}
			/>
		</>
	);
};
