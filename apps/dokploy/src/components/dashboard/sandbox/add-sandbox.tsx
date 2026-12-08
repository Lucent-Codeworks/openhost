import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import type { SandboxTemplateName } from "@dokploy/server/db/schema";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect, RhfTextarea } from "~/components/kit/rhf";
import { api } from "~/utils/api";

const LOCAL = "local";

const schema = z
	.object({
		name: z.string().max(64).optional(),
		source: z.enum(["template", "image"]),
		template: z.string().min(1),
		image: z.string().max(255).optional(),
		serverId: z.string().nullable(),
		cpu: z.number().min(0.1).max(64),
		memoryMb: z.number().int().min(64).max(262_144),
		timeoutMinutes: z.number().min(1).max(1440),
		networkMode: z.enum(["isolated", "internet"]),
		envVars: z.string().optional(),
		runtime: z
			.string()
			.max(64)
			.regex(/^([a-zA-Z0-9][a-zA-Z0-9_.-]*)?$/, "Invalid runtime name")
			.optional(),
	})
	.refine((value) => value.source === "template" || !!value.image?.trim(), {
		message: "Image is required",
		path: ["image"],
	});

type FormValues = z.infer<typeof schema>;

interface Props {
	serverId?: string;
}

export const AddSandbox = ({ serverId }: Props) => {
	const navigate = useNavigate();
	const utils = api.useUtils();
	const [open, setOpen] = useState(false);
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: webServerSettings } =
		api.settings.getWebServerSettings.useQuery();
	const { data: servers } = api.server.withSSHKey.useQuery();
	const { data: templates } = api.sandbox.templates.useQuery();
	const { mutateAsync, isPending, error } = api.sandbox.create.useMutation();

	const showLocalOption = !isCloud && !webServerSettings?.remoteServersOnly;

	const form = useForm<FormValues>({
		defaultValues: {
			name: "",
			source: "template",
			template: "python",
			image: "",
			serverId: serverId ?? null,
			cpu: 1,
			memoryMb: 512,
			timeoutMinutes: 5,
			networkMode: "isolated",
			envVars: "",
			runtime: "",
		},
		resolver: zodResolver(schema),
	});
	const source = form.watch("source");
	const close = () => setOpen(false);

	const onSubmit = async (values: FormValues) => {
		try {
			const sandbox = await mutateAsync({
				name: values.name?.trim() || undefined,
				template:
					values.source === "template"
						? (values.template as SandboxTemplateName)
						: undefined,
				image: values.source === "image" ? values.image?.trim() : undefined,
				serverId: values.serverId,
				cpu: values.cpu,
				memoryMb: values.memoryMb,
				timeoutMs: Math.round(values.timeoutMinutes * 60_000),
				networkMode: values.networkMode,
				envVars: values.envVars?.trim() || undefined,
				runtime: values.runtime?.trim() || undefined,
			});
			notify("success", { header: "Sandbox created" });
			await utils.sandbox.list.invalidate();
			setOpen(false);
			form.reset();
			navigate({
				to: "/dashboard/sandboxes/$sandboxId",
				params: { sandboxId: sandbox.sandboxId },
			});
		} catch {
			notify("error", { header: "Couldn't create the sandbox" });
		}
	};

	const serverOptions = [
		...(showLocalOption ? [{ value: LOCAL, label: "This server" }] : []),
		...(servers ?? []).map((s) => ({ value: s.serverId, label: s.name })),
	];

	return (
		<>
			<Button variant="primary" onClick={() => setOpen(true)}>
				Create sandbox
			</Button>
			<Modal
				visible={open}
				onDismiss={close}
				size="medium"
				header={
					<Header description="An ephemeral, resource-limited container you can drive through the API. It's removed automatically when its timeout expires.">
						New sandbox
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={close}
						primaryLabel="Create"
						onPrimary={() => form.handleSubmit(onSubmit)()}
						loading={isPending}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						form.handleSubmit(onSubmit)();
					}}
				>
					<SpaceBetween size="l">
						{error && <Alert type="error">{error.message}</Alert>}
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="my-sandbox"
							optional
						/>
						<Controller
							control={form.control}
							name="source"
							render={({ field }) => (
								<FormField label="Image">
									<SegmentedControl
										selectedId={field.value}
										onChange={({ detail }) => field.onChange(detail.selectedId)}
										options={[
											{ id: "template", text: "Template" },
											{ id: "image", text: "Custom image" },
										]}
									/>
								</FormField>
							)}
						/>
						{source === "template" ? (
							<RhfSelect
								control={form.control}
								name="template"
								label="Template"
								placeholder="Select a template"
								options={(templates ?? []).map((t) => ({
									value: t.name,
									label: t.name,
									description: t.description,
								}))}
							/>
						) : (
							<RhfInput
								control={form.control}
								name="image"
								label="Custom image"
								placeholder="alpine:3.20"
								description="The image must contain a POSIX shell (sh) and tail."
							/>
						)}
						{(servers?.length ?? 0) > 0 && (
							<Controller
								control={form.control}
								name="serverId"
								render={({ field, fieldState }) => (
									<FormField
										label="Server"
										errorText={fieldState.error?.message}
									>
										<Select
											selectedOption={
												serverOptions.find(
													(o) => o.value === (field.value ?? LOCAL),
												) ?? null
											}
											onChange={({ detail }) =>
												field.onChange(
													detail.selectedOption.value === LOCAL
														? null
														: detail.selectedOption.value,
												)
											}
											options={serverOptions}
											placeholder="Select a server"
										/>
									</FormField>
								)}
							/>
						)}
						<ColumnLayout columns={3}>
							<RhfInput
								control={form.control}
								name="cpu"
								label="CPU cores"
								type="number"
							/>
							<RhfInput
								control={form.control}
								name="memoryMb"
								label="Memory (MB)"
								type="number"
							/>
							<RhfInput
								control={form.control}
								name="timeoutMinutes"
								label="Timeout (minutes)"
								type="number"
							/>
						</ColumnLayout>
						<RhfSelect
							control={form.control}
							name="networkMode"
							label="Network"
							description="Sandboxes never join the shared service network or any application network."
							options={[
								{ value: "isolated", label: "Isolated (no network access)" },
								{ value: "internet", label: "Internet access" },
							]}
						/>
						<RhfInput
							control={form.control}
							name="runtime"
							label="Runtime"
							placeholder="runc"
							optional
							description="A Docker runtime such as runsc (gVisor). It must be installed and registered on the server."
						/>
						<RhfTextarea
							control={form.control}
							name="envVars"
							label="Environment variables"
							placeholder={"KEY=value\nOTHER=value"}
							optional
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
