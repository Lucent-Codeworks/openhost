import FileUpload from "@cloudscape-design/components/file-upload";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";

interface Props {
	containerId: string;
	serverId?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

const VALID_PATH = /^[a-zA-Z0-9.\-_/]+$/;

export const UploadFileModal = ({
	containerId,
	serverId,
	open,
	onOpenChange,
}: Props) => {
	const [destinationPath, setDestinationPath] = useState("/");
	const [files, setFiles] = useState<File[]>([]);
	const { mutateAsync: uploadFile, isPending } =
		api.docker.uploadFileToContainer.useMutation();

	const pathError =
		destinationPath && !VALID_PATH.test(destinationPath)
			? "Only letters, digits, dots, dashes, underscores and slashes are allowed."
			: undefined;

	const close = () => {
		onOpenChange(false);
		setFiles([]);
		setDestinationPath("/");
	};

	const onUpload = async () => {
		const file = files[0];
		if (!file || pathError) return;
		const formData = new FormData();
		formData.append("containerId", containerId);
		formData.append("file", file);
		formData.append("destinationPath", destinationPath);
		if (serverId) formData.append("serverId", serverId);
		await uploadFile(formData)
			.then(() => {
				notify("success", { header: `Uploaded ${file.name}` });
				close();
			})
			.catch((error) =>
				notify("error", {
					header: "Couldn't upload the file",
					content: error.message,
				}),
			);
	};

	return (
		<Modal
			visible={open}
			onDismiss={close}
			header="Upload file to container"
			footer={
				<ModalFooter
					onCancel={close}
					primaryLabel="Upload"
					onPrimary={onUpload}
					loading={isPending}
					disabled={!files.length || !destinationPath || !!pathError}
				/>
			}
		>
			<SpaceBetween size="m">
				<FormField
					label="Destination path"
					description="The full path inside the container, for example /app/config.json."
					errorText={pathError}
					stretch
				>
					<Input
						value={destinationPath}
						onChange={({ detail }) => setDestinationPath(detail.value)}
						placeholder="/path/to/file"
					/>
				</FormField>
				<FormField label="File">
					<FileUpload
						value={files}
						onChange={({ detail }) => setFiles(detail.value.slice(-1))}
						showFileSize
						i18nStrings={{
							uploadButtonText: () => "Choose file",
							dropzoneText: () => "Drop a file to upload",
							removeFileAriaLabel: () => "Remove file",
							limitShowFewer: "Show fewer files",
							limitShowMore: "Show more files",
							errorIconAriaLabel: "Error",
							warningIconAriaLabel: "Warning",
						}}
					/>
				</FormField>
			</SpaceBetween>
		</Modal>
	);
};
