import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfTextarea } from "~/components/kit/rhf";
import { CodeEditor } from "~/components/shared/code-editor";
import { warnSkippedDomains } from "~/components/shared/skipped-domains-toast";
import { slugify } from "~/lib/slug";
import { api, type RouterOutputs } from "~/utils/api";
import { APP_NAME_MESSAGE, APP_NAME_REGEX } from "~/utils/schema";
import { NameField, ServerField, toServerId } from "./new-service-fields";

const AddImportSchema = z.object({
	name: z.string().min(1, { message: "Name is required" }),
	appName: z
		.string()
		.min(1, { message: "App name is required" })
		.regex(APP_NAME_REGEX, { message: APP_NAME_MESSAGE }),
	base64: z.string().min(1, { message: "Paste the exported compose" }),
	serverId: z.string().optional(),
});

type AddImport = z.infer<typeof AddImportSchema>;
type Preview = RouterOutputs["compose"]["previewTemplate"];

interface Props {
	environmentId: string;
	projectName?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const AddImport = ({
	environmentId,
	projectName,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const slug = slugify(projectName);
	const [preview, setPreview] = useState<Preview | null>(null);
	const [error, setError] = useState<string>();
	const previewTemplate = api.compose.previewTemplate.useMutation();
	const createCompose = api.compose.create.useMutation();
	const importCompose = api.compose.import.useMutation();

	const form = useForm<AddImport>({
		defaultValues: { name: "", appName: `${slug}-`, base64: "" },
		resolver: zodResolver(AddImportSchema),
	});

	useEffect(() => {
		if (!open) return;
		form.reset({ name: "", appName: `${slug}-`, base64: "" });
		setPreview(null);
		setError(undefined);
	}, [open, form, slug]);

	const onPreview = async (data: AddImport) => {
		setError(undefined);
		try {
			setPreview(
				await previewTemplate.mutateAsync({
					appName: data.appName,
					base64: data.base64.trim(),
					serverId: toServerId(data.serverId),
				}),
			);
		} catch (e) {
			setError(e instanceof Error ? e.message : "Couldn't read the export.");
		}
	};

	const onImport = async () => {
		const data = form.getValues();
		setError(undefined);
		try {
			const compose = await createCompose.mutateAsync({
				name: data.name,
				appName: data.appName,
				environmentId,
				composeType: "docker-compose",
				serverId: toServerId(data.serverId),
			});
			const { skippedDomains } = await importCompose.mutateAsync({
				composeId: compose.composeId,
				base64: data.base64.trim(),
			});
			notify("success", { header: `Compose ${data.name} imported` });
			warnSkippedDomains(skippedDomains);
			await utils.environment.one.invalidate({ environmentId });
			onOpenChange(false);
		} catch (e) {
			setError(e instanceof Error ? e.message : "Couldn't import the compose.");
		}
	};

	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			size={preview ? "large" : "medium"}
			header={
				<Header
					description={
						preview
							? "Check what the export contains before importing it."
							: "Paste a base64 compose export to preview and import it."
					}
				>
					Import compose
				</Header>
			}
			footer={
				preview ? (
					<ModalFooter
						onCancel={() => onOpenChange(false)}
						extra={<Button onClick={() => setPreview(null)}>Back</Button>}
						primaryLabel="Import"
						onPrimary={onImport}
						loading={createCompose.isPending || importCompose.isPending}
					/>
				) : (
					<ModalFooter
						onCancel={() => onOpenChange(false)}
						primaryLabel="Preview"
						onPrimary={form.handleSubmit(onPreview)}
						loading={previewTemplate.isPending}
					/>
				)
			}
		>
			<SpaceBetween size="l">
				{error && (
					<Alert type="error" header="Import failed">
						{error}
					</Alert>
				)}
				{preview ? (
					<ImportPreview preview={preview} />
				) : (
					<form onSubmit={form.handleSubmit(onPreview)}>
						<SpaceBetween size="l">
							<NameField
								control={form.control}
								setValue={form.setValue}
								projectSlug={slug}
								placeholder="My app"
							/>
							<ServerField control={form.control} name="serverId" />
							<RhfInput
								control={form.control}
								name="appName"
								label="App name"
								description="The name of the Docker service."
							/>
							<RhfTextarea
								control={form.control}
								name="base64"
								label="Export"
								description="The base64 string from Export on another compose."
								rows={6}
							/>
						</SpaceBetween>
					</form>
				)}
			</SpaceBetween>
		</Modal>
	);
};

const ImportPreview = ({ preview }: { preview: Preview }) => (
	<SpaceBetween size="m">
		<ExpandableSection headerText="Docker compose" defaultExpanded>
			<CodeEditor lineWrapping value={preview.compose} disabled />
		</ExpandableSection>
		<Table
			variant="embedded"
			header={
				<Header counter={`(${preview.template.domains.length})`}>
					Domains
				</Header>
			}
			items={preview.template.domains}
			columnDefinitions={[
				{ id: "service", header: "Service", cell: (d) => d.serviceName },
				{ id: "port", header: "Port", cell: (d) => d.port },
				{ id: "host", header: "Host", cell: (d) => d.host || "Generated" },
				{ id: "path", header: "Path", cell: (d) => d.path || "/" },
			]}
			empty={<Box color="text-status-inactive">No domains.</Box>}
		/>
		<ExpandableSection
			headerText="Environment variables"
			headerCounter={`(${preview.template.envs.length})`}
		>
			{preview.template.envs.length ? (
				<CodeEditor
					language="properties"
					lineWrapping
					value={preview.template.envs.join("\n")}
					disabled
				/>
			) : (
				<Box color="text-status-inactive">None.</Box>
			)}
		</ExpandableSection>
		<ExpandableSection
			headerText="Mounts"
			headerCounter={`(${preview.template.mounts.length})`}
		>
			{preview.template.mounts.length ? (
				<SpaceBetween size="m">
					{preview.template.mounts.map((mount) => (
						<ExpandableSection
							key={mount.filePath}
							variant="footer"
							headerText={mount.filePath}
						>
							<CodeEditor lineWrapping value={mount.content} disabled />
						</ExpandableSection>
					))}
				</SpaceBetween>
			) : (
				<Box color="text-status-inactive">None.</Box>
			)}
		</ExpandableSection>
	</SpaceBetween>
);
