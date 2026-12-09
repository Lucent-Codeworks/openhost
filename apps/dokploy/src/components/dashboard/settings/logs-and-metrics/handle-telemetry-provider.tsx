import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tiles from "@cloudscape-design/components/tiles";
import type {
	TelemetryProviderType,
	TelemetrySignal,
} from "@dokploy/server/services/logs-and-metrics/types";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { telemetryProviderIcons } from "~/components/icons/telemetry-provider-icons";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect, RhfToggle } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const TOP_LEVEL_KEYS = new Set(["endpoint", "apiKey", "apiSecret"]);

const SIGNAL_OPTIONS: Array<{
	value: string;
	label: string;
	signals: TelemetrySignal[];
}> = [
	{ value: "logs", label: "Logs", signals: ["logs"] },
	{ value: "metrics", label: "Metrics", signals: ["metrics"] },
	{
		value: "logs,metrics",
		label: "Logs & Metrics",
		signals: ["logs", "metrics"],
	},
];

const providerForm = z.object({
	name: z.string().min(1, "Name is required"),
	providerType: z.string().min(1, "Provider is required"),
	signals: z.string().min(1, "Select what this provider sends"),
	enabled: z.boolean(),
	fields: z.record(z.string(), z.string().optional()),
});

type ProviderForm = z.infer<typeof providerForm>;

const toSignals = (value: string) =>
	SIGNAL_OPTIONS.find((option) => option.value === value)?.signals ?? [];

interface Props {
	telemetryProviderId?: string;
	/** Replaces the default trigger button. */
	children?: ReactNode;
	/** Controlled mode; no trigger is rendered when `open` is set without children. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const agentsUsingProvider = (
	targets:
		| Array<{
				name: string;
				telemetryProviderIds: string[];
		  }>
		| undefined,
	telemetryProviderId: string,
) =>
	(targets ?? [])
		.filter((target) =>
			target.telemetryProviderIds.includes(telemetryProviderId),
		)
		.map((target) => target.name)
		.join(", ");

export const HandleTelemetryProvider = ({
	telemetryProviderId,
	children,
	open: controlledOpen,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = controlledOpen ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [initialFields, setInitialFields] = useState<Record<string, string>>(
		{},
	);
	const [clearedKeys, setClearedKeys] = useState<Record<string, boolean>>({});

	const { data: availableTypes } =
		api.telemetryProvider.availableTypes.useQuery();
	const { data: provider } = api.telemetryProvider.one.useQuery(
		{ telemetryProviderId: telemetryProviderId || "" },
		{ enabled: !!telemetryProviderId, refetchOnWindowFocus: false },
	);

	const createMutation = api.telemetryProvider.create.useMutation();
	const updateMutation = api.telemetryProvider.update.useMutation();
	const {
		isPending: isSaving,
		error,
		isError,
	} = telemetryProviderId ? updateMutation : createMutation;
	const {
		mutateAsync: testConnection,
		isPending: isTestingRaw,
		error: testError,
		isError: testIsError,
		reset: resetTest,
	} = api.telemetryProvider.testConnection.useMutation();
	const {
		mutateAsync: testConnectionById,
		isPending: isTestingById,
		error: testByIdError,
		isError: testByIdIsError,
		reset: resetTestById,
	} = api.telemetryProvider.testConnectionById.useMutation();

	const form = useForm<ProviderForm>({
		defaultValues: {
			name: "",
			providerType: "",
			signals: "",
			enabled: true,
			fields: {},
		},
		resolver: zodResolver(providerForm),
	});

	const providerType = form.watch("providerType");
	const signalsValue = form.watch("signals");
	const fieldValues = form.watch("fields");
	const signals = toSignals(signalsValue);

	const selectedType = availableTypes?.find((t) => t.type === providerType);
	const signalOptions = SIGNAL_OPTIONS.filter((option) =>
		option.signals.every((s) => selectedType?.signals.includes(s)),
	);
	const visibleFields = (selectedType?.credentialFields ?? []).filter(
		(field) => !field.signal || signals.includes(field.signal),
	);

	useEffect(() => {
		if (provider) {
			const extraConfig = (provider.extraConfig ?? {}) as Record<
				string,
				string
			>;
			form.reset({
				name: provider.name,
				providerType: provider.providerType,
				signals: provider.signals.join(","),
				enabled: provider.enabled,
				fields: extraConfig,
			});
			setInitialFields(extraConfig);
		} else {
			form.reset();
			setInitialFields({});
		}
		setClearedKeys({});
	}, [form, provider, isOpen]);

	useEffect(() => {
		if (isOpen) {
			resetTest();
			resetTestById();
			createMutation.reset();
			updateMutation.reset();
		}
		// The mutation objects change every render; only opening should reset them.
		// biome-ignore lint/correctness/useExhaustiveDependencies: see above
	}, [isOpen]);

	const buildPayload = () => {
		const payload: {
			name: string;
			providerType: TelemetryProviderType;
			signals: TelemetrySignal[];
			enabled: boolean;
			endpoint?: string | null;
			apiKey?: string | null;
			apiSecret?: string | null;
			extraConfig?: Record<string, string>;
		} = {
			name: form.getValues("name"),
			providerType: providerType as TelemetryProviderType,
			signals,
			enabled: form.getValues("enabled"),
		};
		const extraConfig: Record<string, string> = {};
		let hasExtraConfigFields = false;
		for (const field of visibleFields) {
			const value = fieldValues[field.key] ?? "";
			if (
				field.key === "endpoint" ||
				field.key === "apiKey" ||
				field.key === "apiSecret"
			) {
				if (value) {
					payload[field.key] = value;
				} else if (clearedKeys[field.key]) {
					payload[field.key] = null;
				}
			} else {
				hasExtraConfigFields = true;
				extraConfig[field.key] = value;
			}
		}
		if (hasExtraConfigFields) {
			payload.extraConfig = extraConfig;
		}
		return payload;
	};

	// Required fields are per type and signal, so zod can't know them up front.
	const validateRequiredFields = () => {
		let valid = true;
		for (const field of visibleFields) {
			const value = fieldValues[field.key] ?? "";
			const keepsStored =
				!!telemetryProviderId &&
				TOP_LEVEL_KEYS.has(field.key) &&
				!clearedKeys[field.key];
			if (field.required && !value && !keepsStored) {
				form.setError(`fields.${field.key}`, {
					message: `${field.label} is required`,
				});
				valid = false;
			}
		}
		return valid;
	};

	const topLevelKeys = visibleFields
		.filter((field) => TOP_LEVEL_KEYS.has(field.key))
		.map((field) => field.key);
	const touchedTopLevelKeys = topLevelKeys.filter(
		(key) => !!fieldValues[key] || clearedKeys[key],
	);
	const touchedExtraConfigKeys = visibleFields
		.filter((field) => !TOP_LEVEL_KEYS.has(field.key))
		.map((field) => field.key)
		.filter((key) => (fieldValues[key] ?? "") !== (initialFields[key] ?? ""));
	const touchedAnyCredentialField =
		touchedTopLevelKeys.length > 0 || touchedExtraConfigKeys.length > 0;
	const isPartiallyTouched =
		!!telemetryProviderId &&
		touchedAnyCredentialField &&
		touchedTopLevelKeys.length < topLevelKeys.length;
	const signalsChanged =
		!!provider && signalsValue !== provider.signals.join(",");

	const showTestResult = (result: { warning?: string }) => {
		if (result.warning) {
			notify("info", { header: result.warning });
		} else {
			notify("success", { header: "Connection tested successfully" });
		}
	};

	const onTest = async () => {
		if (!(await form.trigger(["providerType", "signals"]))) return;
		if (telemetryProviderId && !touchedAnyCredentialField) {
			await testConnectionById({
				telemetryProviderId,
				...(signalsChanged ? { signals } : {}),
			})
				.then(showTestResult)
				.catch(() => {
					// The test error is shown in the modal.
				});
			return;
		}
		if (!validateRequiredFields()) return;
		await testConnection(buildPayload())
			.then(showTestResult)
			.catch(() => {
				// The test error is shown in the modal.
			});
	};

	const onSubmit = async () => {
		if (!validateRequiredFields()) return;
		const payload = buildPayload();
		let warning: string | undefined;
		let reapplied = false;
		try {
			if (telemetryProviderId) {
				const result = await updateMutation.mutateAsync({
					telemetryProviderId,
					...payload,
				});
				warning = result.warning;
				reapplied = result.reapplied;
			} else {
				await createMutation.mutateAsync(payload);
			}
		} catch {
			// The mutation error is shown in the modal.
			return;
		}
		utils.telemetryProvider.all.invalidate();
		utils.telemetryProvider.serverStatus.invalidate();
		if (telemetryProviderId) {
			utils.telemetryProvider.one.invalidate({ telemetryProviderId });
		}
		const agents =
			telemetryProviderId &&
			agentsUsingProvider(
				utils.telemetryProvider.serverStatus.getData(),
				telemetryProviderId,
			);
		if (warning) {
			notify("warning", { header: "Provider updated", content: warning });
		} else {
			notify("success", {
				header: telemetryProviderId ? "Provider updated" : "Provider added",
				content:
					reapplied && agents
						? `The Vector agent on ${agents} was re-applied.`
						: undefined,
			});
		}
		setIsOpen(false);
	};

	const isTesting = isTestingRaw || isTestingById;

	const showTrigger = children !== undefined || controlledOpen === undefined;
	const submit = form.handleSubmit(onSubmit);
	const errorMessage =
		testError?.message || testByIdError?.message || error?.message;

	return (
		<>
			{showTrigger && (
				<Trigger onOpen={() => setIsOpen(true)}>
					{children ??
						(telemetryProviderId ? (
							<Button iconName="edit">Edit</Button>
						) : (
							<Button variant="primary">Add provider</Button>
						))}
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				size="large"
				header={
					<Header description="Vector ships container logs and host and container metrics from every server you deploy it on to this provider.">
						{telemetryProviderId ? "Edit provider" : "Add provider"}
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel={telemetryProviderId ? "Save changes" : "Add provider"}
						onPrimary={() => void submit()}
						loading={isSaving}
						extra={
							<Button
								loading={isTesting}
								disabled={!providerType || isPartiallyTouched}
								onClick={() => void onTest()}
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
						void submit();
					}}
				>
					<SpaceBetween size="l">
						{(isError || testIsError || testByIdIsError) && (
							<Alert
								type="error"
								header={
									testIsError || testByIdIsError
										? "Connection test failed"
										: "Couldn't save the provider"
								}
							>
								{errorMessage}
							</Alert>
						)}
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="Production Loki"
						/>
						<Controller
							control={form.control}
							name="providerType"
							render={({ field, fieldState }) => (
								<FormField
									label="Provider"
									errorText={fieldState.error?.message}
									description={
										telemetryProviderId
											? "The provider type can't be changed after it's created."
											: undefined
									}
									stretch
								>
									<Tiles
										value={field.value || null}
										onChange={({ detail }) => {
											field.onChange(detail.value);
											form.setValue("signals", "");
											form.setValue("fields", {});
											form.clearErrors();
										}}
										columns={3}
										items={(availableTypes ?? []).map((type) => {
											const ProviderIcon =
												telemetryProviderIcons[
													type.type as keyof typeof telemetryProviderIcons
												];
											return {
												value: type.type,
												label: type.label,
												disabled: !!telemetryProviderId,
												image: ProviderIcon ? (
													<ProviderIcon className="size-8" />
												) : undefined,
											};
										})}
									/>
								</FormField>
							)}
						/>
						{selectedType && (
							<RhfSelect
								control={form.control}
								name="signals"
								label="Sends"
								placeholder="Choose what this provider sends"
								options={signalOptions.map((option) => ({
									value: option.value,
									label: option.label,
								}))}
							/>
						)}
						{visibleFields.map((credentialField) => {
							const canClear =
								!!telemetryProviderId &&
								TOP_LEVEL_KEYS.has(credentialField.key) &&
								!credentialField.required;
							const cleared = !!clearedKeys[credentialField.key];
							return (
								<Controller
									key={credentialField.key}
									control={form.control}
									name={`fields.${credentialField.key}`}
									render={({ field, fieldState }) => (
										<FormField
											label={
												credentialField.required ? (
													credentialField.label
												) : (
													<span>
														{credentialField.label} <i>- optional</i>
													</span>
												)
											}
											description={credentialField.helpText}
											errorText={fieldState.error?.message}
											secondaryControl={
												canClear ? (
													<Button
														formAction="none"
														onClick={() => {
															setClearedKeys((prev) => ({
																...prev,
																[credentialField.key]:
																	!prev[credentialField.key],
															}));
															field.onChange("");
														}}
													>
														{cleared ? "Keep" : "Clear"}
													</Button>
												) : undefined
											}
										>
											<Input
												type={
													credentialField.type === "password"
														? "password"
														: "text"
												}
												value={field.value ?? ""}
												onChange={({ detail }) => field.onChange(detail.value)}
												onBlur={field.onBlur}
												disabled={cleared}
												invalid={!!fieldState.error}
												placeholder={
													cleared
														? "Will be cleared on update"
														: telemetryProviderId &&
																TOP_LEVEL_KEYS.has(credentialField.key)
															? "Leave blank to keep existing"
															: credentialField.placeholder
												}
												autoComplete={
													credentialField.type === "password"
														? "new-password"
														: "off"
												}
											/>
										</FormField>
									)}
								/>
							);
						})}
						<RhfToggle control={form.control} name="enabled" label="Enabled" />
						{isPartiallyTouched && (
							<Alert type="info">
								You changed something that needs a fresh credential to test.
								Fill in every credential field to test with the new values, or
								revert it to test with what's already saved.
							</Alert>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
