import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import BreadcrumbGroup from "@cloudscape-design/components/breadcrumb-group";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Icon from "@cloudscape-design/components/icon";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { colorBorderDividerDefault } from "@cloudscape-design/design-tokens";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { CodeEditor } from "~/components/shared/code-editor";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

type Props = {
	serverId?: string;
	/** The element that opens the modal. */
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
} & (
	| { containerId: string; volumeName?: undefined }
	| { volumeName: string; containerId?: undefined }
);

const joinPath = (base: string, name: string) =>
	base === "/" ? `/${name}` : `${base}/${name}`;

const decodeBase64 = (base64: string) => {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes;
};

export const FilesExplorerModal = ({
	containerId,
	volumeName,
	serverId,
	children,
	open: controlledOpen,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const open = controlledOpen ?? ownOpen;
	const [path, setPath] = useState("/");
	const [selectedFile, setSelectedFile] = useState<string | null>(null);
	const [editorContent, setEditorContent] = useState("");
	const [pendingDelete, setPendingDelete] = useState<{
		path: string;
		isDirectory: boolean;
	} | null>(null);

	const isVolume = !!volumeName;
	const utils = api.useUtils();

	const containerEntries = api.docker.listContainerFiles.useQuery(
		{ containerId: containerId ?? "", path, serverId },
		{ enabled: open && !isVolume, retry: false },
	);
	const volumeEntries = api.dockerVolume.listVolumeFiles.useQuery(
		{ volumeName: volumeName ?? "", path, serverId },
		{ enabled: open && isVolume, retry: false },
	);
	const {
		data: entries,
		isLoading: isLoadingEntries,
		error: entriesError,
		refetch: refetchEntries,
		isRefetching,
	} = isVolume ? volumeEntries : containerEntries;

	const containerFile = api.docker.readContainerFile.useQuery(
		{ containerId: containerId ?? "", path: selectedFile ?? "/", serverId },
		{ enabled: open && !isVolume && !!selectedFile, retry: false },
	);
	const volumeFile = api.dockerVolume.readVolumeFile.useQuery(
		{ volumeName: volumeName ?? "", path: selectedFile ?? "/", serverId },
		{ enabled: open && isVolume && !!selectedFile, retry: false },
	);
	const {
		data: file,
		isLoading: isLoadingFile,
		error: fileError,
		refetch: refetchFile,
	} = isVolume ? volumeFile : containerFile;

	const fileBytes = useMemo(
		() => (file ? decodeBase64(file.content) : null),
		[file],
	);
	const isBinary = useMemo(
		() => !!fileBytes?.some((byte) => byte === 0),
		[fileBytes],
	);

	useEffect(() => {
		if (fileBytes && !isBinary)
			setEditorContent(new TextDecoder().decode(fileBytes));
	}, [fileBytes, isBinary]);

	const writeContainerFile = api.docker.writeContainerFile.useMutation();
	const writeVolumeFile = api.dockerVolume.writeVolumeFile.useMutation();
	const deleteContainerFile = api.docker.deleteContainerFile.useMutation();
	const deleteVolumeFile = api.dockerVolume.deleteVolumeFile.useMutation();
	const isSaving = writeContainerFile.isPending || writeVolumeFile.isPending;

	const saveFile = async () => {
		if (!selectedFile) return;
		try {
			if (isVolume)
				await writeVolumeFile.mutateAsync({
					volumeName,
					path: selectedFile,
					content: editorContent,
					serverId,
				});
			else
				await writeContainerFile.mutateAsync({
					containerId: containerId ?? "",
					path: selectedFile,
					content: editorContent,
					serverId,
				});
			notify("success", { header: "File saved" });
			refetchFile();
		} catch (error) {
			notify("error", {
				header: "Couldn't save the file",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	const deleteEntry = async (entryPath: string) => {
		try {
			if (isVolume) {
				await deleteVolumeFile.mutateAsync({
					volumeName,
					path: entryPath,
					serverId,
				});
				await utils.dockerVolume.listVolumeFiles.invalidate();
			} else {
				await deleteContainerFile.mutateAsync({
					containerId: containerId ?? "",
					path: entryPath,
					serverId,
				});
				await utils.docker.listContainerFiles.invalidate();
			}
			notify("success", { header: `Deleted ${entryPath}` });
			if (selectedFile === entryPath) setSelectedFile(null);
		} catch (error) {
			notify("error", {
				header: "Couldn't delete",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	const segments = path.split("/").filter(Boolean);

	const navigate = (nextPath: string) => {
		setPath(nextPath || "/");
		setSelectedFile(null);
	};

	const setOpen = (value: boolean) => {
		setOwnOpen(value);
		onOpenChange?.(value);
		if (!value) {
			setPath("/");
			setSelectedFile(null);
			setEditorContent("");
		}
	};

	const downloadFile = () => {
		if (!fileBytes || !selectedFile) return;
		const url = URL.createObjectURL(new Blob([fileBytes]));
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = selectedFile.split("/").pop() ?? "file";
		anchor.click();
		URL.revokeObjectURL(url);
	};

	const panel = {
		border: `1px solid ${colorBorderDividerDefault}`,
		borderRadius: 8,
	};

	return (
		<>
			{children && <Trigger onOpen={() => setOpen(true)}>{children}</Trigger>}
			<Modal
				visible={open}
				onDismiss={() => setOpen(false)}
				size="max"
				header={
					<Header
						description={
							isVolume
								? `Browse and edit files in the ${volumeName} volume.`
								: "Browse and edit files in the container's filesystem."
						}
					>
						{isVolume ? "Volume files" : "Container files"}
					</Header>
				}
				footer={
					<ModalFooter onCancel={() => setOpen(false)} cancelLabel="Close" />
				}
			>
				<SpaceBetween size="s">
					<div className="flex items-center gap-2">
						<div className="min-w-0 flex-1">
							<BreadcrumbGroup
								ariaLabel="Path"
								items={[
									{ text: "/", href: "/" },
									...segments.map((segment, i) => ({
										text: segment,
										href: `/${segments.slice(0, i + 1).join("/")}`,
									})),
								]}
								onFollow={(e) => {
									e.preventDefault();
									navigate(e.detail.href);
								}}
							/>
						</div>
						<Button
							iconName="refresh"
							variant="icon"
							ariaLabel="Refresh"
							loading={isRefetching}
							onClick={() => refetchEntries()}
						/>
					</div>
					<div className="flex min-h-[55vh] max-h-[65vh] gap-4">
						<div className="w-72 shrink-0 overflow-y-auto p-1" style={panel}>
							{isLoadingEntries ? (
								<Box padding="s">
									<StatusIndicator type="loading">Loading</StatusIndicator>
								</Box>
							) : entriesError ? (
								<Alert type="error">{entriesError.message}</Alert>
							) : (
								<ul className="flex flex-col">
									{path !== "/" && (
										<li>
											<Button
												variant="inline-link"
												iconName="folder"
												onClick={() =>
													navigate(`/${segments.slice(0, -1).join("/")}`)
												}
											>
												..
											</Button>
										</li>
									)}
									{entries?.length === 0 && (
										<Box padding="xs" color="text-body-secondary">
											Empty directory
										</Box>
									)}
									{entries?.map((entry) => {
										const entryPath = joinPath(path, entry.name);
										return (
											<li
												key={entry.name}
												className="group flex items-center gap-1 px-1"
											>
												<div className="min-w-0 flex-1 truncate">
													<Button
														variant="inline-link"
														iconName={entry.isDirectory ? "folder" : "file"}
														onClick={() =>
															entry.isDirectory
																? navigate(entryPath)
																: setSelectedFile(entryPath)
														}
													>
														{selectedFile === entryPath ? (
															<b>{entry.name}</b>
														) : (
															entry.name
														)}
													</Button>
												</div>
												<span className="opacity-0 group-hover:opacity-100 focus-within:opacity-100">
													<Button
														variant="inline-icon"
														iconName="remove"
														ariaLabel={`Delete ${entry.name}`}
														onClick={() =>
															setPendingDelete({
																path: entryPath,
																isDirectory: entry.isDirectory,
															})
														}
													/>
												</span>
											</li>
										);
									})}
								</ul>
							)}
						</div>
						<div className="flex min-w-0 flex-1 flex-col gap-2">
							{!selectedFile ? (
								<div
									className="flex flex-1 items-center justify-center"
									style={{ ...panel, borderStyle: "dashed" }}
								>
									<Box color="text-body-secondary">
										<Icon name="file" /> Choose a file to view or edit it.
									</Box>
								</div>
							) : isLoadingFile ? (
								<StatusIndicator type="loading">
									Loading the file
								</StatusIndicator>
							) : fileError ? (
								<Alert type="error">{fileError.message}</Alert>
							) : (
								<>
									<Header
										variant="h3"
										actions={
											<SpaceBetween direction="horizontal" size="xs">
												<Button iconName="download" onClick={downloadFile}>
													Download
												</Button>
												<Button
													variant="primary"
													loading={isSaving}
													disabled={isBinary || file?.truncated}
													onClick={saveFile}
												>
													Save
												</Button>
											</SpaceBetween>
										}
									>
										<Box variant="code">{selectedFile}</Box>
									</Header>
									{file?.truncated ? (
										<Alert type="warning">
											This file is larger than 512 KB, so only a truncated
											preview is shown and editing is off. Download it, or use
											the terminal for full access.
										</Alert>
									) : isBinary ? (
										<Box
											color="text-body-secondary"
											textAlign="center"
											padding="xl"
										>
											Binary file. Download it instead.
										</Box>
									) : (
										<div className="flex-1 overflow-auto" style={panel}>
											<CodeEditor
												lineWrapping
												value={editorContent}
												onChange={setEditorContent}
												wrapperClassName="h-full font-mono"
											/>
										</div>
									)}
								</>
							)}
						</div>
					</div>
				</SpaceBetween>
			</Modal>
			<DialogAction
				open={!!pendingDelete}
				onOpenChange={(next) => !next && setPendingDelete(null)}
				title={`Delete ${pendingDelete?.path.split("/").pop()}?`}
				confirmLabel="Delete"
				description={`Permanently deletes ${pendingDelete?.path}${pendingDelete?.isDirectory ? " and everything in it" : ""}.`}
				onClick={async () => {
					if (pendingDelete) await deleteEntry(pendingDelete.path);
				}}
			/>
		</>
	);
};
