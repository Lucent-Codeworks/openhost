import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Icon from "@cloudscape-design/components/icon";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import TreeView from "@cloudscape-design/components/tree-view";
import { colorBorderDividerDefault } from "@cloudscape-design/design-tokens";
import { useEffect, useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";
import { CreateFileDialog } from "./create-file-dialog";

interface Props {
	id: string;
	type: "application" | "compose";
	repoPath: string;
	onClose: () => void;
}

type DirectoryEntry = {
	name: string;
	path: string;
	type: "file" | "directory";
	children?: DirectoryEntry[];
};

const sortEntries = (entries: DirectoryEntry[]): DirectoryEntry[] =>
	[...entries]
		.sort((a, b) =>
			a.type !== b.type
				? a.type === "directory"
					? -1
					: 1
				: a.name.localeCompare(b.name),
		)
		.map((e) => (e.children ? { ...e, children: sortEntries(e.children) } : e));

export const PatchEditor = ({ id, type, repoPath, onClose }: Props) => {
	const [selectedFile, setSelectedFile] = useState<string | null>(null);
	const [fileContent, setFileContent] = useState("");
	const [expanded, setExpanded] = useState<string[]>([]);

	const utils = api.useUtils();
	const refresh = () => utils.patch.byEntityId.invalidate({ id, type });

	const { data: directories, isPending: isDirLoading } =
		api.patch.readRepoDirectories.useQuery(
			{ id, type, repoPath },
			{ enabled: !!repoPath },
		);
	const { data: patches } = api.patch.byEntityId.useQuery(
		{ id, type },
		{ enabled: !!id },
	);
	const saveAsPatch = api.patch.saveFileAsPatch.useMutation();
	const markForDeletion = api.patch.markFileForDeletion.useMutation();
	const updatePatch = api.patch.update.useMutation();

	const { data: fileData, isFetching: isFileLoading } =
		api.patch.readRepoFile.useQuery(
			{ id, type, filePath: selectedFile || "" },
			{ enabled: !!selectedFile },
		);

	useEffect(() => {
		if (fileData !== undefined) setFileContent(fileData);
	}, [fileData]);

	const tree = useMemo(() => sortEntries(directories ?? []), [directories]);
	const deleted = new Set(
		patches?.filter((p) => p.type === "delete").map((p) => p.filePath),
	);
	const deletionPatch = patches?.find(
		(p) => p.filePath === selectedFile && p.type === "delete",
	);
	const hasChanges = fileData !== undefined && fileContent !== fileData;

	const fail = (header: string) => (err: { message: string }) =>
		notify("error", { header, content: err.message });

	const handleSave = () => {
		if (!selectedFile) return;
		saveAsPatch
			.mutateAsync({
				id,
				type,
				filePath: selectedFile,
				content: fileContent,
				patchType: "update",
			})
			.then(() => {
				notify("success", { header: "Patch saved" });
				refresh();
			})
			.catch(fail("Failed to save patch"));
	};

	const handleMarkForDeletion = () => {
		if (!selectedFile) return;
		markForDeletion
			.mutateAsync({ id, type, filePath: selectedFile })
			.then(() => {
				notify("success", { header: "File marked for deletion" });
				refresh();
			})
			.catch(fail("Failed to mark file for deletion"));
	};

	const handleUnmarkDeletion = () => {
		if (!deletionPatch) return;
		updatePatch
			.mutateAsync({
				patchId: deletionPatch.patchId,
				type: "update",
				content: fileData || "",
			})
			.then(() => {
				notify("success", { header: "Deletion unmarked" });
				refresh();
			})
			.catch(fail("Failed to unmark deletion"));
	};

	const handleCreateFile = (
		folderPath: string,
		filename: string,
		content: string,
	) => {
		const filePath = folderPath ? `${folderPath}/${filename}` : filename;
		saveAsPatch
			.mutateAsync({ id, type, filePath, content, patchType: "create" })
			.then(() => {
				notify("success", { header: "File created" });
				refresh();
			})
			.catch(fail("Failed to create file"));
	};

	return (
		<Container
			disableContentPaddings
			header={
				<Header
					description={
						selectedFile
							? `Editing ${selectedFile}`
							: "Select a file from the tree to edit"
					}
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<Button onClick={onClose}>Back to patches</Button>
							{selectedFile &&
								(deletionPatch ? (
									<Button
										loading={updatePatch.isPending}
										onClick={handleUnmarkDeletion}
									>
										Unmark deletion
									</Button>
								) : (
									<>
										<Button
											loading={markForDeletion.isPending}
											onClick={handleMarkForDeletion}
										>
											Mark for deletion
										</Button>
										<Button
											variant="primary"
											loading={saveAsPatch.isPending}
											disabled={!hasChanges}
											onClick={handleSave}
										>
											Save patch
										</Button>
									</>
								))}
						</SpaceBetween>
					}
				>
					Edit file
				</Header>
			}
		>
			<div
				className="grid h-[600px] grid-cols-[260px_1fr]"
				style={{ borderTop: `1px solid ${colorBorderDividerDefault}` }}
			>
				<div
					className="h-full overflow-auto p-2"
					style={{ borderRight: `1px solid ${colorBorderDividerDefault}` }}
				>
					<SpaceBetween size="xs">
						<SpaceBetween direction="horizontal" size="xxs" alignItems="center">
							<CreateFileDialog
								folderPath=""
								alwaysVisible
								onCreate={(filename, content) =>
									handleCreateFile("", filename, content)
								}
							/>
							<Box variant="small">New file in root</Box>
						</SpaceBetween>
						{isDirLoading ? (
							<StatusIndicator type="loading">Loading files</StatusIndicator>
						) : tree.length === 0 ? (
							<Box color="text-body-secondary">No files found</Box>
						) : (
							<TreeView
								ariaLabel="Repository files"
								ariaRole="list"
								items={tree}
								getItemId={(e) => e.path}
								getItemChildren={(e) =>
									e.type === "directory" ? (e.children ?? []) : undefined
								}
								expandedItems={expanded}
								onItemToggle={({ detail }) =>
									setExpanded((prev) =>
										detail.expanded
											? [...prev, detail.id]
											: prev.filter((p) => p !== detail.id),
									)
								}
								renderItem={(e) =>
									e.type === "directory"
										? {
												icon: <Icon name="folder" />,
												content: e.name,
												actions: (
													<span className="group">
														<CreateFileDialog
															folderPath={e.path}
															alwaysVisible
															onCreate={(filename, content) =>
																handleCreateFile(e.path, filename, content)
															}
														/>
													</span>
												),
											}
										: {
												icon: (
													<Icon
														name={deleted.has(e.path) ? "remove" : "file"}
														variant={deleted.has(e.path) ? "error" : "normal"}
													/>
												),
												content: (
													<Button
														variant="inline-link"
														onClick={() => setSelectedFile(e.path)}
													>
														{selectedFile === e.path ? <b>{e.name}</b> : e.name}
													</Button>
												),
											}
								}
							/>
						)}
					</SpaceBetween>
				</div>
				<div className="relative h-full overflow-hidden">
					{isFileLoading ? (
						<Box padding="l">
							<StatusIndicator type="loading">Loading file</StatusIndicator>
						</Box>
					) : selectedFile ? (
						<CodeEditor
							value={fileContent}
							onChange={(value) => setFileContent(value || "")}
							className="h-full w-full"
							wrapperClassName="h-full"
							lineWrapping
						/>
					) : (
						<Box textAlign="center" color="text-body-secondary" padding="xxl">
							Select a file to edit
						</Box>
					)}
				</div>
			</div>
		</Container>
	);
};
