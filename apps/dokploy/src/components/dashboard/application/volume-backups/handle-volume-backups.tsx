import Alert from "@cloudscape-design/components/alert";
import Autosuggest from "@cloudscape-design/components/autosuggest";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfToggle } from "~/components/kit/rhf";
import { RhfSchedule } from "~/components/kit/rhf-schedule";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";
import type { CacheType } from "../domains/handle-domain";

const formSchema = z
	.object({
		name: z.string().min(1, "Name is required"),
		cronExpression: z.string().min(1, "Cron expression is required"),
		volumeName: z
			.string()
			.min(1, "Volume name is required")
			.regex(
				/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/,
				"Use letters, numbers and ._- and start with a letter or number.",
			),
		prefix: z.string(),
		keepLatestCount: z.number().int().gte(1, "Must be at least 1").optional(),
		turnOff: z.boolean(),
		enabled: z.boolean(),
		serviceType: z.enum([
			"application",
			"compose",
			"postgres",
			"mariadb",
			"mongo",
			"mysql",
			"redis",
			"libsql",
		]),
		serviceName: z.string(),
		destinationId: z.string().min(1, "Destination required"),
	})
	.superRefine((data, ctx) => {
		if (data.serviceType === "compose" && !data.serviceName) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Service name is required",
				path: ["serviceName"],
			});
		}
	});

type FormValues = z.infer<typeof formSchema>;

interface Props {
	id?: string;
	volumeBackupId?: string;
	volumeBackupType?:
		| "application"
		| "compose"
		| "postgres"
		| "mariadb"
		| "mongo"
		| "mysql"
		| "redis";
	/** Replaces the default button, e.g. with a menu item. */
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleVolumeBackups = ({
	id,
	volumeBackupId,
	volumeBackupType,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [cacheType, setCacheType] = useState<CacheType>("cache");
	const utils = api.useUtils();
	const isCompose = volumeBackupType === "compose";

	const defaults: FormValues = {
		name: "",
		cronExpression: "",
		volumeName: "",
		prefix: "",
		keepLatestCount: undefined,
		turnOff: false,
		enabled: true,
		serviceName: "",
		serviceType: volumeBackupType ?? "application",
		destinationId: "",
	};
	const form = useForm<FormValues>({
		resolver: zodResolver(formSchema),
		defaultValues: defaults,
	});
	const serviceName = useWatch({ control: form.control, name: "serviceName" });

	const { data: destinations } = api.destination.all.useQuery(undefined, {
		enabled: visible,
	});
	const { data: volumeBackup } = api.volumeBackups.one.useQuery(
		{ volumeBackupId: volumeBackupId || "" },
		{ enabled: !!volumeBackupId && visible },
	);
	const { data: mounts } = api.mounts.allNamedByApplicationId.useQuery(
		{ applicationId: id || "" },
		{ enabled: !!id && visible && volumeBackupType === "application" },
	);
	const {
		data: services,
		isFetching: isLoadingServices,
		error: errorServices,
		refetch: refetchServices,
	} = api.compose.loadServices.useQuery(
		{ composeId: id || "", type: cacheType },
		{
			retry: false,
			refetchOnWindowFocus: false,
			enabled: !!id && visible && isCompose,
		},
	);
	const { data: mountsByService } = api.compose.loadMountsByService.useQuery(
		{ composeId: id || "", serviceName },
		{ enabled: !!id && visible && isCompose && !!serviceName },
	);

	useEffect(() => {
		if (!visible) return;
		if (volumeBackupId && volumeBackup)
			form.reset({
				name: volumeBackup.name,
				cronExpression: volumeBackup.cronExpression,
				volumeName: volumeBackup.volumeName || "",
				prefix: volumeBackup.prefix,
				keepLatestCount: volumeBackup.keepLatestCount || undefined,
				turnOff: volumeBackup.turnOff,
				enabled: volumeBackup.enabled || false,
				serviceName: volumeBackup.serviceName || "",
				destinationId: volumeBackup.destinationId,
				serviceType: volumeBackup.serviceType,
			});
		else if (!volumeBackupId) form.reset(defaults);
	}, [visible, volumeBackup, volumeBackupId]);

	const { mutateAsync, isPending } = volumeBackupId
		? api.volumeBackups.update.useMutation()
		: api.volumeBackups.create.useMutation();

	const onSubmit = form.handleSubmit(async (values) => {
		if (!id && !volumeBackupId) return;
		await mutateAsync({
			...values,
			volumeBackupId: volumeBackupId || "",
			serviceType: volumeBackupType,
			...(volumeBackupType === "application" && { applicationId: id || "" }),
			...(volumeBackupType === "compose" && { composeId: id || "" }),
			...(volumeBackupType === "postgres" && {
				serverId: id || "",
				postgresId: id || "",
			}),
			...(volumeBackupType === "mariadb" && { mariadbId: id || "" }),
			...(volumeBackupType === "mongo" && { mongoId: id || "" }),
			...(volumeBackupType === "mysql" && { mysqlId: id || "" }),
			...(volumeBackupType === "redis" && { redisId: id || "" }),
		})
			.then(() => {
				notify("success", {
					header: volumeBackupId
						? "Volume backup updated"
						: "Volume backup created",
				});
				utils.volumeBackups.list.invalidate({ id, volumeBackupType });
				setVisible(false);
			})
			.catch((error) =>
				notify("error", {
					header: "Error saving the volume backup",
					content: error instanceof Error ? error.message : undefined,
				}),
			);
	});

	const volumeSuggestions = (isCompose ? mountsByService : mounts) ?? [];

	const reloadServices = (next: CacheType) => {
		if (cacheType === next) refetchServices();
		else setCacheType(next);
	};

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			) : (
				open === undefined && (
					<Button onClick={() => setVisible(true)}>
						{volumeBackupId ? "Edit" : "Add volume backup"}
					</Button>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="large"
				header={volumeBackupId ? "Edit volume backup" : "Add volume backup"}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel={volumeBackupId ? "Save" : "Create"}
						onPrimary={onSubmit}
						loading={isPending}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						onSubmit();
					}}
				>
					<SpaceBetween size="m">
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="Daily data backup"
						/>
						<RhfSchedule control={form.control} name="cronExpression" />
						<Controller
							control={form.control}
							name="destinationId"
							render={({ field, fieldState }) => {
								const options = (destinations ?? []).map((d) => ({
									label: d.name,
									value: d.destinationId,
									tags: d.encryptionEnabled ? ["Encrypted"] : undefined,
								}));
								return (
									<FormField
										label="Destination"
										description="Where the backup files are stored."
										errorText={fieldState.error?.message}
									>
										<Select
											selectedOption={
												options.find((o) => o.value === field.value) ?? null
											}
											options={options}
											placeholder="Choose a destination"
											empty="No destinations. Add one in Settings."
											invalid={!!fieldState.error}
											onChange={({ detail }) =>
												field.onChange(detail.selectedOption.value)
											}
										/>
									</FormField>
								);
							}}
						/>
						{isCompose && (
							<>
								{errorServices && (
									<Alert type="warning">{errorServices.message}</Alert>
								)}
								<Controller
									control={form.control}
									name="serviceName"
									render={({ field, fieldState }) => (
										<FormField
											label="Service"
											errorText={fieldState.error?.message}
											secondaryControl={
												<ButtonDropdown
													loading={isLoadingServices}
													items={[
														{
															id: "cache",
															text: "From the last deployment",
															description:
																"Reads the services from the last deployment or fetch.",
														},
														{
															id: "fetch",
															text: "From the repository",
															description:
																"Clones the repository to read the services.",
														},
													]}
													onItemClick={({ detail }) =>
														reloadServices(detail.id as CacheType)
													}
												>
													Reload services
												</ButtonDropdown>
											}
										>
											<Select
												selectedOption={
													field.value
														? { label: field.value, value: field.value }
														: null
												}
												options={(services ?? []).map((s) => ({
													label: s,
													value: s,
												}))}
												placeholder="Choose a service"
												empty="No services found"
												invalid={!!fieldState.error}
												onChange={({ detail }) =>
													field.onChange(detail.selectedOption.value)
												}
											/>
										</FormField>
									)}
								/>
							</>
						)}
						<Controller
							control={form.control}
							name="volumeName"
							render={({ field, fieldState }) => (
								<FormField
									label="Volume"
									description="The Docker volume to back up. Pick a detected one or type its name."
									errorText={fieldState.error?.message}
								>
									<Autosuggest
										value={field.value}
										onChange={({ detail }) => field.onChange(detail.value)}
										options={volumeSuggestions.map((v) => ({
											value: v.Name || "",
										}))}
										placeholder="my-volume"
										enteredTextLabel={(v) => `Use "${v}"`}
										empty="No volumes detected"
										invalid={!!fieldState.error}
									/>
								</FormField>
							)}
						/>
						<ColumnLayout columns={2}>
							<RhfInput
								control={form.control}
								name="prefix"
								label="Prefix"
								description="Folder in the destination. Each service gets its own folder inside it."
								placeholder="backups/"
							/>
							<RhfInput
								control={form.control}
								name="keepLatestCount"
								label="Keep latest"
								description="How many recent backups to keep. Empty keeps all."
								type="number"
								optional
							/>
						</ColumnLayout>
						<RhfToggle
							control={form.control}
							name="turnOff"
							label="Stop the container during the backup"
							description="Prevents corrupted files, but the service is briefly unavailable."
						/>
						<RhfToggle control={form.control} name="enabled" label="Enabled" />
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
