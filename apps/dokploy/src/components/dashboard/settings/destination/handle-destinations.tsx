import Alert from "@cloudscape-design/components/alert";
import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	ADDITIONAL_FLAG_ERROR,
	ADDITIONAL_FLAG_REGEX,
} from "@dokploy/server/db/validations/destination";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect, RhfToggle } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";
import { S3_PROVIDERS } from "./constants";

const addDestination = z.object({
	name: z.string().min(1, "Name is required"),
	provider: z.string().min(1, "Provider is required"),
	accessKeyId: z.string().min(1, "Access Key Id is required"),
	secretAccessKey: z.string().min(1, "Secret Access Key is required"),
	bucket: z.string().min(1, "Bucket is required"),
	region: z.string(),
	endpoint: z.string().min(1, "Endpoint is required"),
	serverId: z.string().optional(),
	additionalFlags: z
		.array(
			z.object({
				value: z
					.string()
					.min(1, "Flag cannot be empty")
					.regex(ADDITIONAL_FLAG_REGEX, ADDITIONAL_FLAG_ERROR),
			}),
		)
		.optional(),
	encryptionEnabled: z.boolean(),
	encryptionKey: z.string(),
});

type AddDestination = z.infer<typeof addDestination>;

interface Props {
	destinationId?: string;
	/** Replaces the default trigger button. */
	children?: ReactNode;
	/** Controlled mode; no trigger is rendered when `open` is set without children. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

const providerOptions = S3_PROVIDERS.map((p) => ({
	value: p.key,
	label: p.name,
}));

export const HandleDestinations = ({
	destinationId,
	children,
	open: controlledOpen,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const open = controlledOpen ?? ownOpen;
	const setOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [testError, setTestError] = useState<string | null>(null);
	const utils = api.useUtils();
	const { data: servers } = api.server.withSSHKey.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();

	const { mutateAsync, error, isPending } = destinationId
		? api.destination.update.useMutation()
		: api.destination.create.useMutation();

	const { data: destination } = api.destination.one.useQuery(
		{
			destinationId: destinationId || "",
		},
		{
			enabled: !!destinationId,
			refetchOnWindowFocus: false,
		},
	);
	const { mutateAsync: testConnection, isPending: isPendingConnection } =
		api.destination.testConnection.useMutation();

	const form = useForm<AddDestination>({
		defaultValues: {
			provider: "",
			accessKeyId: "",
			bucket: "",
			name: "",
			region: "",
			secretAccessKey: "",
			endpoint: "",
			additionalFlags: [],
			encryptionEnabled: false,
			encryptionKey: "",
		},
		resolver: zodResolver(addDestination),
	});

	const hasStoredKey = typeof destination?.encryptionKey === "string";
	const encryptionEnabled = form.watch("encryptionEnabled");
	const encryptionKey = form.watch("encryptionKey");

	const { fields, append, remove } = useFieldArray({
		control: form.control,
		name: "additionalFlags",
	});

	useEffect(() => {
		if (destination) {
			form.reset({
				name: destination.name,
				provider: destination.provider || "",
				accessKeyId: destination.accessKey,
				secretAccessKey: destination.secretAccessKey,
				bucket: destination.bucket,
				region: destination.region,
				endpoint: destination.endpoint,
				additionalFlags:
					destination.additionalFlags?.map((f) => ({ value: f })) ?? [],
				encryptionEnabled: destination.encryptionEnabled,
				encryptionKey: destination.encryptionKey ?? "",
			});
		} else {
			form.reset();
		}
	}, [form, form.reset, form.formState.isSubmitSuccessful, destination]);

	useEffect(() => {
		if (open) setTestError(null);
	}, [open]);

	const onSubmit = form.handleSubmit(async (data) => {
		if (
			!hasStoredKey &&
			data.encryptionEnabled &&
			data.encryptionKey.length < 16
		) {
			form.setError("encryptionKey", {
				message: "The encryption key must be at least 16 characters",
			});
			return;
		}
		await mutateAsync({
			provider: data.provider || "",
			accessKey: data.accessKeyId,
			bucket: data.bucket,
			endpoint: data.endpoint,
			name: data.name,
			region: data.region,
			secretAccessKey: data.secretAccessKey,
			destinationId: destinationId || "",
			additionalFlags: data.additionalFlags?.map((f) => f.value) ?? [],
			encryptionEnabled: data.encryptionEnabled,
			encryptionKey:
				hasStoredKey || !data.encryptionEnabled
					? undefined
					: data.encryptionKey,
		})
			.then(async () => {
				notify("success", {
					header: destinationId
						? `Updated destination ${data.name}`
						: `Created destination ${data.name}`,
				});
				await utils.destination.all.invalidate();
				if (destinationId) {
					await utils.destination.one.invalidate({ destinationId });
				}
				setOpen(false);
			})
			.catch(() => {
				// The mutation error is shown in the modal.
			});
	});

	const handleTestConnection = async (serverId?: string) => {
		setTestError(null);
		const valid = await form.trigger([
			"provider",
			"accessKeyId",
			"secretAccessKey",
			"bucket",
			"endpoint",
			"additionalFlags",
		]);
		if (!valid) {
			setTestError("Fill in the required fields to test the connection.");
			return;
		}

		if (isCloud && !serverId) {
			setTestError("Choose a server to test the connection from.");
			return;
		}

		const provider = form.getValues("provider");
		const accessKey = form.getValues("accessKeyId");
		const secretKey = form.getValues("secretAccessKey");
		const bucket = form.getValues("bucket");
		const endpoint = form.getValues("endpoint");
		const region = form.getValues("region");

		const connectionString = `:s3,provider=${provider},access_key_id=${accessKey},secret_access_key=${secretKey},endpoint=${endpoint}${region ? `,region=${region}` : ""}:${bucket}`;

		await testConnection({
			provider,
			accessKey,
			bucket,
			endpoint,
			name: "Test",
			region,
			secretAccessKey: secretKey,
			serverId,
			additionalFlags:
				form.getValues("additionalFlags")?.map((f) => f.value) ?? [],
		})
			.then(() => {
				notify("success", { header: "Connected to the destination" });
			})
			.catch((e) => {
				setTestError(
					`${e.message}\n\nTry manually: rclone ls ${connectionString}`,
				);
			});
	};

	const serverOptions = [
		...(servers ?? []).map((server) => ({
			value: server.serverId,
			label: server.name,
		})),
		{ value: "none", label: "None" },
	];

	const showTrigger = children !== undefined || controlledOpen === undefined;

	return (
		<>
			{showTrigger && (
				<Trigger onOpen={() => setOpen(true)}>
					{children ??
						(destinationId ? (
							<Button iconName="edit">Edit</Button>
						) : (
							<Button variant="primary">Create destination</Button>
						))}
				</Trigger>
			)}
			<Modal
				visible={open}
				onDismiss={() => setOpen(false)}
				header={destinationId ? "Edit destination" : "Create destination"}
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel={destinationId ? "Save changes" : "Create destination"}
						onPrimary={() => void onSubmit()}
						loading={isPending}
						extra={
							<Button
								loading={isPendingConnection}
								onClick={() =>
									void handleTestConnection(
										isCloud ? form.getValues("serverId") : undefined,
									)
								}
							>
								Test connection
							</Button>
						}
					/>
				}
			>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void onSubmit();
					}}
				>
					<SpaceBetween size="l">
						<Box variant="p" color="text-body-secondary">
							Backups are uploaded to this S3-compatible bucket. Check the
							credentials and endpoint so backups are stored safely.
						</Box>
						{error && (
							<Alert type="error" header="Couldn't save the destination">
								{error.message}
							</Alert>
						)}
						{testError && (
							<Alert
								type="error"
								header="Connection test failed"
								dismissible
								onDismiss={() => setTestError(null)}
							>
								<span
									style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}
								>
									{testError}
								</span>
							</Alert>
						)}
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="S3 bucket"
						/>
						<RhfSelect
							control={form.control}
							name="provider"
							label="Provider"
							placeholder="Choose an S3 provider"
							options={providerOptions}
							filtering
						/>
						<RhfInput
							control={form.control}
							name="accessKeyId"
							label="Access key ID"
							placeholder="xcas41dasde"
						/>
						<RhfInput
							control={form.control}
							name="secretAccessKey"
							label="Secret access key"
							placeholder="asd123asdasw"
						/>
						<RhfInput
							control={form.control}
							name="bucket"
							label="Bucket"
							placeholder="dokploy-bucket"
						/>
						<RhfInput
							control={form.control}
							name="region"
							label="Region"
							placeholder="us-east-1"
						/>
						<RhfInput
							control={form.control}
							name="endpoint"
							label="Endpoint"
							placeholder="https://us.bucket.aws/s3"
						/>
						<FormField
							label={
								<span>
									Additional flags <i>- optional</i>
								</span>
							}
							description="Extra rclone flags passed to every upload."
							stretch
						>
							<AttributeEditor
								items={fields}
								onAddButtonClick={() => append({ value: "" })}
								onRemoveButtonClick={({ detail }) => remove(detail.itemIndex)}
								addButtonText="Add flag"
								removeButtonText="Remove"
								empty="No additional flags."
								definition={[
									{
										label: "Flag",
										errorText: (_, index) =>
											form.formState.errors.additionalFlags?.[index]?.value
												?.message,
										control: (_, index) => (
											<Controller
												control={form.control}
												name={`additionalFlags.${index}.value`}
												render={({ field, fieldState }) => (
													<Input
														value={field.value ?? ""}
														onChange={({ detail }) =>
															field.onChange(detail.value)
														}
														onBlur={field.onBlur}
														placeholder="--s3-sign-accept-encoding=false"
														invalid={!!fieldState.error}
													/>
												)}
											/>
										),
									},
								]}
							/>
						</FormField>
						<RhfToggle
							control={form.control}
							name="encryptionEnabled"
							label="Encrypt backups"
							description="Encrypts backups before they are uploaded to this destination."
						/>
						{(encryptionEnabled || hasStoredKey) && (
							<SpaceBetween size="l">
								<RhfInput
									control={form.control}
									name="encryptionKey"
									label="Encryption key"
									type="password"
									readOnly={hasStoredKey}
									placeholder="At least 16 characters"
									description={
										hasStoredKey
											? "The key can't be changed once saved. To use a different key, create a new destination."
											: "Generate a key or paste your own. It can't be changed once saved."
									}
									secondaryControl={
										<SpaceBetween direction="horizontal" size="xs">
											<CopyToClipboard
												variant="icon"
												textToCopy={encryptionKey}
												copyButtonAriaLabel="Copy encryption key"
												copySuccessText="Encryption key copied"
												copyErrorText="Couldn't copy the encryption key"
											/>
											{!hasStoredKey && (
												<Button
													iconName="key"
													formAction="none"
													onClick={() =>
														form.setValue(
															"encryptionKey",
															Array.from(
																crypto.getRandomValues(new Uint8Array(32)),
																(byte) => byte.toString(16).padStart(2, "0"),
															).join(""),
															{ shouldValidate: true },
														)
													}
												>
													Generate
												</Button>
											)}
										</SpaceBetween>
									}
								/>
								<Alert type="warning">
									Store this key outside openhost. Without it, encrypted backups
									can't be restored.
								</Alert>
								{encryptionEnabled && (
									<Alert type="info">
										New backups are encrypted; existing backups stay as they
										are.
									</Alert>
								)}
							</SpaceBetween>
						)}
						{isCloud && (
							<RhfSelect
								control={form.control}
								name="serverId"
								label="Test server"
								optional
								description="Choose a server to test the destination from. If you don't have a server, choose None."
								placeholder="Choose a server"
								options={serverOptions}
							/>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
