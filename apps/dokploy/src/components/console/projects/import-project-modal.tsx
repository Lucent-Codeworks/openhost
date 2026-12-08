import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FileUpload from "@cloudscape-design/components/file-upload";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useEffect, useState } from "react";
import {
	AutofillDecoy,
	MIN_PASSPHRASE_LENGTH,
} from "~/components/dashboard/project/export-import/passphrase-fields";
import { api, type RouterOutputs } from "~/utils/api";
import { notify } from "../notify";

type Preview = RouterOutputs["projectExportImport"]["importPreview"];

const HOST_SERVER = "local";

export const ImportProjectModal = ({
	visible,
	onDismiss,
}: {
	visible: boolean;
	onDismiss: () => void;
}) => {
	const utils = api.useUtils();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: servers } = api.server.withSSHKey.useQuery(undefined, {
		enabled: visible,
	});
	const previewMutation = api.projectExportImport.importPreview.useMutation();
	const importMutation = api.projectExportImport.import.useMutation();
	const [files, setFiles] = useState<File[]>([]);
	const [bundle, setBundle] = useState<string | null>(null);
	const [passphrase, setPassphrase] = useState("");
	const [preview, setPreview] = useState<Preview | null>(null);
	const [serverId, setServerId] = useState("");

	useEffect(() => {
		if (!visible) return;
		setFiles([]);
		setBundle(null);
		setPassphrase("");
		setPreview(null);
		setServerId(isCloud ? "" : HOST_SERVER);
	}, [visible, isCloud]);

	const dismiss = () => {
		if (!importMutation.isPending) onDismiss();
	};

	const onPreview = async () => {
		if (!bundle) return;
		try {
			setPreview(await previewMutation.mutateAsync({ bundle, passphrase }));
		} catch {
			// The mutation error is shown in the modal.
		}
	};

	const onImport = async () => {
		if (!bundle) return;
		try {
			const result = await importMutation.mutateAsync({
				bundle,
				passphrase,
				serverId: serverId === HOST_SERVER ? undefined : serverId,
			});
			await utils.project.all.invalidate();
			notify(result.warnings.length > 0 ? "warning" : "success", {
				header: `Imported as ${result.projectName}`,
				content:
					result.warnings.length > 0 ? (
						<ul className="list-disc pl-4">
							{result.warnings.map((warning) => (
								<li key={warning}>{warning}</li>
							))}
						</ul>
					) : (
						"Its services were created but not deployed."
					),
			});
			onDismiss();
		} catch {
			// The mutation error is shown in the modal.
		}
	};

	const serverOptions = [
		...(isCloud ? [] : [{ value: HOST_SERVER, label: "openhost host" }]),
		...(servers ?? []).map((s) => ({ value: s.serverId, label: s.name })),
	];
	const error = preview ? importMutation.error : previewMutation.error;
	const services =
		preview?.environments.flatMap((env) =>
			env.services.map((service) => ({ ...service, environment: env.name })),
		) ?? [];

	return (
		<Modal
			visible={visible}
			onDismiss={dismiss}
			size="large"
			header="Import project"
			footer={
				<Box float="right">
					<SpaceBetween direction="horizontal" size="xs">
						{preview ? (
							<>
								<Button
									variant="link"
									disabled={importMutation.isPending}
									onClick={() => setPreview(null)}
								>
									Back
								</Button>
								<Button
									variant="primary"
									loading={importMutation.isPending}
									disabled={!serverId}
									onClick={() => void onImport()}
								>
									Import
								</Button>
							</>
						) : (
							<>
								<Button variant="link" onClick={dismiss}>
									Cancel
								</Button>
								<Button
									variant="primary"
									loading={previewMutation.isPending}
									disabled={
										!bundle || passphrase.length < MIN_PASSPHRASE_LENGTH
									}
									onClick={() => void onPreview()}
								>
									Next
								</Button>
							</>
						)}
					</SpaceBetween>
				</Box>
			}
		>
			<SpaceBetween size="l">
				<Box color="text-body-secondary">
					Create a project from a file exported from another openhost instance.
					Services are created but not deployed.
				</Box>
				{error && (
					<Alert
						type="error"
						header={preview ? "Import failed" : "Couldn't read the file"}
					>
						{error.message}
					</Alert>
				)}
				{!preview ? (
					<>
						<FormField
							label="Export file"
							description="The .dokploy file created by Export."
						>
							<FileUpload
								value={files}
								onChange={async ({ detail }) => {
									setFiles(detail.value);
									setBundle(
										detail.value[0] ? await detail.value[0].text() : null,
									);
								}}
								accept=".dokploy"
								showFileSize
								showFileLastModified
								i18nStrings={{
									uploadButtonText: () => "Choose file",
									dropzoneText: () => "Drop the file to upload",
									removeFileAriaLabel: () => "Remove file",
									errorIconAriaLabel: "Error",
									warningIconAriaLabel: "Warning",
								}}
							/>
						</FormField>
						<AutofillDecoy />
						<FormField
							label="Passphrase"
							description="The passphrase chosen when the file was exported."
						>
							<Input
								type="password"
								autoComplete={false}
								value={passphrase}
								onChange={({ detail }) => setPassphrase(detail.value)}
								nativeInputAttributes={{
									"data-1p-ignore": "true",
									"data-lpignore": "true",
								}}
							/>
						</FormField>
					</>
				) : (
					<>
						<FormField
							label="Server"
							description="Where the imported services will run."
						>
							<Select
								selectedOption={
									serverOptions.find((o) => o.value === serverId) ?? null
								}
								onChange={({ detail }) =>
									setServerId(detail.selectedOption.value ?? "")
								}
								options={serverOptions}
								placeholder="Choose a server"
							/>
						</FormField>
						<Table
							variant="embedded"
							header={
								<Box variant="h3">{`Services to import (${services.length})`}</Box>
							}
							items={services}
							columnDefinitions={[
								{ id: "name", header: "Name", cell: (s) => s.name },
								{ id: "type", header: "Type", cell: (s) => s.type },
								{
									id: "environment",
									header: "Environment",
									cell: (s) => s.environment,
								},
							]}
							empty="This file has no services."
						/>
						{preview.warnings.length > 0 && (
							<Alert type="warning" header="Check before importing">
								<ul className="list-disc pl-4">
									{preview.warnings.map((warning) => (
										<li key={warning}>{warning}</li>
									))}
								</ul>
							</Alert>
						)}
					</>
				)}
			</SpaceBetween>
		</Modal>
	);
};
