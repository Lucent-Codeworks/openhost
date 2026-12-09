import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FileUpload from "@cloudscape-design/components/file-upload";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

interface Props {
	applicationId: string;
}

export const SaveDragNDrop = ({ applicationId }: Props) => {
	const { data, refetch } = api.application.one.useQuery({ applicationId });
	const { mutateAsync, isPending } =
		api.application.dropDeployment.useMutation();
	const [buildPath, setBuildPath] = useState("");
	const [files, setFiles] = useState<File[]>([]);

	useEffect(() => {
		if (data) setBuildPath(data.dropBuildPath || "");
	}, [data]);

	const onDeploy = async () => {
		const zip = files[0];
		if (!zip) return;
		const formData = new FormData();
		formData.append("zip", zip);
		formData.append("applicationId", applicationId);
		if (buildPath) formData.append("dropBuildPath", buildPath);

		await mutateAsync(formData)
			.then(async () => {
				notify("success", { header: "Deployment started" });
				setFiles([]);
				await refetch();
			})
			.catch(() => {
				notify("error", { header: "Error uploading the deployment" });
			});
	};

	return (
		<SpaceBetween size="m">
			<FormField
				label="Build path"
				description="Folder inside the zip to build from. Leave empty for the root."
			>
				<Input
					value={buildPath}
					placeholder="/"
					onChange={({ detail }) => setBuildPath(detail.value)}
				/>
			</FormField>
			<FormField label="Zip file">
				<FileUpload
					value={files}
					onChange={({ detail }) => setFiles(detail.value)}
					accept=".zip"
					showFileSize
					showFileLastModified
					constraintText="A .zip archive of your project."
					i18nStrings={{
						uploadButtonText: () => "Choose file",
						dropzoneText: () => "Drop a zip file to upload",
						removeFileAriaLabel: () => "Remove file",
						limitShowFewer: "Show fewer files",
						limitShowMore: "Show more files",
						errorIconAriaLabel: "Error",
						warningIconAriaLabel: "Warning",
					}}
				/>
			</FormField>
			<Box float="right">
				<Button
					variant="primary"
					loading={isPending}
					disabled={files.length === 0}
					onClick={onDeploy}
				>
					Deploy
				</Button>
			</Box>
		</SpaceBetween>
	);
};
