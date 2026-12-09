import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { EditPatchDialog } from "./edit-patch-dialog";
import { PatchEditor } from "./patch-editor";

interface Props {
	id: string;
	type: "application" | "compose";
}

const TYPE_STATUS = {
	create: "success",
	update: "info",
	delete: "error",
} as const;

export const ShowPatches = ({ id, type }: Props) => {
	const [repoPath, setRepoPath] = useState<string | null>(null);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);

	const utils = api.useUtils();
	const { data: patches = [], isPending } = api.patch.byEntityId.useQuery(
		{ id, type },
		{ enabled: !!id },
	);
	const ensureRepo = api.patch.ensureRepo.useMutation();
	const togglePatch = api.patch.toggleEnabled.useMutation();
	const deletePatch = api.patch.delete.useMutation();

	const selected = patches.find((p) => p.patchId === selectedId);
	const refresh = () => utils.patch.byEntityId.invalidate({ id, type });

	if (repoPath) {
		return (
			<PatchEditor
				id={id}
				type={type}
				repoPath={repoPath}
				onClose={() => setRepoPath(null)}
			/>
		);
	}

	const openEditor = () =>
		ensureRepo
			.mutateAsync({ id, type })
			.then(setRepoPath)
			.catch((err) =>
				notify("error", {
					header: "Error preparing the repository",
					content: err.message,
				}),
			);

	const setEnabled = (enabled: boolean) => {
		if (!selected) return;
		togglePatch
			.mutateAsync({ patchId: selected.patchId, enabled })
			.then(() => {
				notify("success", { header: "Patch updated" });
				refresh();
			})
			.catch((err) =>
				notify("error", {
					header: "Error updating the patch",
					content: err.message,
				}),
			);
	};

	const createButton = (
		<Button
			variant="primary"
			loading={ensureRepo.isPending}
			onClick={openEditor}
		>
			Create patch
		</Button>
	);

	return (
		<>
			<Table
				variant="container"
				loading={isPending}
				loadingText="Loading patches"
				items={patches}
				trackBy="patchId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.patchId ?? null)
				}
				header={
					<Header
						counter={patches.length ? `(${patches.length})` : undefined}
						description="Changes to the repository's files, applied after each clone and before the build."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<ButtonDropdown
									disabled={!selected}
									items={[
										{
											id: "edit",
											text: "Edit contents",
											disabled: selected?.type === "delete",
										},
										{
											id: "toggle",
											text: selected?.enabled
												? "Skip on the next build"
												: "Apply on the next build",
										},
										{ id: "delete", text: "Delete" },
									]}
									onItemClick={({ detail }) => {
										if (detail.id === "toggle") setEnabled(!selected?.enabled);
										else setDialog(detail.id as "edit" | "delete");
									}}
								>
									Actions
								</ButtonDropdown>
								{createButton}
							</SpaceBetween>
						}
					>
						Patches
					</Header>
				}
				columnDefinitions={[
					{
						id: "path",
						header: "File path",
						cell: (p) => <span className="font-mono">{p.filePath}</span>,
					},
					{
						id: "type",
						header: "Type",
						cell: (p) => (
							<StatusIndicator
								type={TYPE_STATUS[p.type]}
								iconAriaLabel={p.type}
							>
								{p.type}
							</StatusIndicator>
						),
					},
					{
						id: "enabled",
						header: "Next build",
						cell: (p) =>
							p.enabled ? (
								<StatusIndicator type="success">Applied</StatusIndicator>
							) : (
								<StatusIndicator type="stopped">Skipped</StatusIndicator>
							),
					},
				]}
				empty={
					<Box textAlign="center" color="inherit" padding="l">
						<SpaceBetween size="xs">
							<b>No patches yet</b>
							<Box variant="p" color="inherit">
								Patch configs, env files or code before each build.
							</Box>
							{createButton}
						</SpaceBetween>
					</Box>
				}
			/>
			{selected && (
				<>
					<EditPatchDialog
						patchId={selected.patchId}
						entityId={id}
						type={type}
						open={dialog === "edit"}
						onOpenChange={(o) => setDialog(o ? "edit" : null)}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(o) => setDialog(o ? "delete" : null)}
						title="Delete patch"
						confirmLabel="Delete"
						description={`Delete the patch for ${selected.filePath}? It won't be applied to future builds.`}
						onClick={async () => {
							await deletePatch
								.mutateAsync({ patchId: selected.patchId })
								.then(() => {
									notify("success", { header: "Patch deleted" });
									setSelectedId(null);
									refresh();
								})
								.catch((err) =>
									notify("error", {
										header: "Error deleting the patch",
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
