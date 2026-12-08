import { ChevronDown, FilePlus2 } from "lucide-react";
import { useState } from "react";
import { EditPatchDialog } from "~/components/dashboard/application/patches/edit-patch-dialog";
import { PatchEditor } from "~/components/dashboard/application/patches/patch-editor";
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

type Patch = RouterOutputs["patch"]["byEntityId"][number];

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

const keepMenuOpen = (event: Event) => event.preventDefault();

const CHANGE_LABEL: Record<Patch["type"], string> = {
	create: "Adds the file",
	update: "Changes the file",
	delete: "Deletes the file",
};

export const PatchesPanel = ({ applicationId }: { applicationId: string }) => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canEdit = !!permissions?.service.create;
	const canDelete = !!permissions?.service.delete;

	const { data: patches = [], isPending } = api.patch.byEntityId.useQuery({
		id: applicationId,
		type: "application",
	});
	const ensureRepo = api.patch.ensureRepo.useMutation();
	const toggle = api.patch.toggleEnabled.useMutation();
	const remove = api.patch.delete.useMutation();

	const [repoPath, setRepoPath] = useState<string | null>(null);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [query, setQuery] = useState("");
	const selected = patches.find((p) => p.patchId === selectedId);
	const filtered = patches.filter((p) =>
		p.filePath.toLowerCase().includes(query.trim().toLowerCase()),
	);

	const refresh = () =>
		utils.patch.byEntityId.invalidate({
			id: applicationId,
			type: "application",
		});

	if (repoPath) {
		return (
			<PatchEditor
				id={applicationId}
				type="application"
				repoPath={repoPath}
				onClose={() => {
					setRepoPath(null);
					void refresh();
				}}
			/>
		);
	}

	// The editor browses a clone of the repository, made or refreshed here.
	const openEditor = async () => {
		try {
			setRepoPath(
				await ensureRepo.mutateAsync({
					id: applicationId,
					type: "application",
				}),
			);
		} catch (error) {
			notify("error", {
				header: "Couldn't open the repository",
				content: errorMessage(error),
			});
		}
	};

	const setEnabled = async (patch: Patch, enabled: boolean) => {
		try {
			await toggle.mutateAsync({ patchId: patch.patchId, enabled });
			await refresh();
			notify("success", {
				header: enabled
					? `${patch.filePath} is applied from the next build`
					: `${patch.filePath} is skipped from the next build`,
			});
		} catch (error) {
			notify("error", {
				header: `Couldn't update ${patch.filePath}`,
				content: errorMessage(error),
			});
		}
	};

	const deletePatch = async (patch: Patch) => {
		try {
			await remove.mutateAsync({ patchId: patch.patchId });
			setSelectedId(null);
			await refresh();
			notify("success", { header: `Patch for ${patch.filePath} deleted` });
		} catch (error) {
			notify("error", {
				header: `Couldn't delete the patch for ${patch.filePath}`,
				content: errorMessage(error),
			});
		}
	};

	const columns: ResourceColumn<Patch>[] = [
		{
			id: "file",
			header: "File",
			isRowHeader: true,
			sortValue: (p) => p.filePath,
			cell: (p) => (
				<code className="break-all font-mono text-xs">{p.filePath}</code>
			),
		},
		{
			id: "change",
			header: "Change",
			sortValue: (p) => p.type,
			cell: (p) => CHANGE_LABEL[p.type],
		},
		{
			id: "status",
			header: "Status",
			sortValue: (p) => (p.enabled ? 0 : 1),
			cell: (p) =>
				p.enabled ? (
					<StatusIndicator type="success">Applied</StatusIndicator>
				) : (
					<StatusIndicator type="stopped">Skipped</StatusIndicator>
				),
		},
	];

	const canEditContent = selected && selected.type !== "delete";

	return (
		<Container
			disableContentPadding
			header={
				<ContainerHeader
					title="Patches"
					counter={patches.length}
					description="Changes to the repository's files, applied after each clone and before the build."
					actions={
						canEdit || canDelete ? (
							<>
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button variant="outline" size="sm" disabled={!selected}>
											Actions
											<ChevronDown className="opacity-70" />
										</Button>
									</DropdownMenuTrigger>
									{selected && (
										<DropdownMenuContent align="end" className="w-56">
											{canEdit && canEditContent && (
												<EditPatchDialog
													patchId={selected.patchId}
													entityId={applicationId}
													type="application"
													onSuccess={() => void refresh()}
												>
													<DropdownMenuItem onSelect={keepMenuOpen}>
														Edit contents
													</DropdownMenuItem>
												</EditPatchDialog>
											)}
											{canEdit && (
												<DropdownMenuItem
													onSelect={() =>
														void setEnabled(selected, !selected.enabled)
													}
												>
													{selected.enabled
														? "Skip on the next build"
														: "Apply on the next build"}
												</DropdownMenuItem>
											)}
											{canDelete && (
												<>
													<DropdownMenuSeparator />
													<DialogAction
														title={`Delete the patch for ${selected.filePath}?`}
														description="Builds use the file as it is in the repository again."
														type="destructive"
														onClick={() => deletePatch(selected)}
													>
														<DropdownMenuItem
															onSelect={keepMenuOpen}
															variant="destructive"
														>
															Delete
														</DropdownMenuItem>
													</DialogAction>
												</>
											)}
										</DropdownMenuContent>
									)}
								</DropdownMenu>
								{canEdit && (
									<Button
										size="sm"
										onClick={() => void openEditor()}
										isLoading={ensureRepo.isPending}
									>
										<FilePlus2 aria-hidden />
										Create patch
									</Button>
								)}
							</>
						) : undefined
					}
				/>
			}
		>
			<ResourceTable
				tableId="application-patches"
				ariaLabel="Patches"
				items={filtered}
				columns={columns}
				getRowId={(p) => p.patchId}
				loading={isPending}
				selection={{ mode: "single", selectedId, onChange: setSelectedId }}
				defaultSort={{ columnId: "file", desc: false }}
				filter={
					patches.length > 0 ? (
						<FilterBar
							query={query}
							onQueryChange={setQuery}
							placeholder="Find patches by file"
							matchCount={filtered.length}
							totalCount={patches.length}
							onClear={() => setQuery("")}
						/>
					) : undefined
				}
				empty={
					patches.length === 0 ? (
						<div className="flex flex-col items-center gap-1 py-6 text-sm">
							<span className="font-bold">No patches</span>
							<span className="max-w-md text-center text-muted-foreground">
								Patch a config file or a line of code without committing it to
								the repository.
							</span>
						</div>
					) : (
						<div className="py-6 text-center text-sm text-muted-foreground">
							No patches match the filter.
						</div>
					)
				}
			/>
		</Container>
	);
};
