import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useState } from "react";
import { type Control, useForm } from "react-hook-form";
import { z } from "zod";
import { ModalFooter } from "~/components/kit/modal-footer";
import {
	type Option,
	RhfCustom,
	RhfInput,
	RhfSelect,
	RhfToggle,
} from "~/components/kit/rhf";
import { API_KEY_NAME_MAX_LENGTH, apiKeyNameSchema } from "~/lib/api-keys";
import { api } from "~/utils/api";

const formSchema = z.object({
	name: apiKeyNameSchema,
	prefix: z.string().optional(),
	expiresIn: z.number().nullable(),
	organizationId: z.string().min(1, "Organization is required"),
	rateLimitEnabled: z.boolean().optional(),
	rateLimitTimeWindow: z.number().nullable(),
	rateLimitMax: z.number().nullable(),
	remaining: z.number().nullable().optional(),
	refillAmount: z.number().nullable().optional(),
	refillInterval: z.number().nullable().optional(),
});

type FormValues = z.infer<typeof formSchema>;
type NumberField =
	| "expiresIn"
	| "rateLimitTimeWindow"
	| "rateLimitMax"
	| "remaining"
	| "refillAmount"
	| "refillInterval";

const EXPIRATION_OPTIONS = [
	{ label: "Never", value: "0" },
	{ label: "1 day", value: String(60 * 60 * 24) },
	{ label: "7 days", value: String(60 * 60 * 24 * 7) },
	{ label: "30 days", value: String(60 * 60 * 24 * 30) },
	{ label: "90 days", value: String(60 * 60 * 24 * 90) },
	{ label: "1 year", value: String(60 * 60 * 24 * 365) },
];

const TIME_WINDOW_OPTIONS = [
	{ label: "1 minute", value: String(60 * 1000) },
	{ label: "5 minutes", value: String(5 * 60 * 1000) },
	{ label: "15 minutes", value: String(15 * 60 * 1000) },
	{ label: "30 minutes", value: String(30 * 60 * 1000) },
	{ label: "1 hour", value: String(60 * 60 * 1000) },
	{ label: "1 day", value: String(24 * 60 * 60 * 1000) },
];

const REFILL_INTERVAL_OPTIONS = [
	{ label: "1 hour", value: String(60 * 60 * 1000) },
	{ label: "6 hours", value: String(6 * 60 * 60 * 1000) },
	{ label: "12 hours", value: String(12 * 60 * 60 * 1000) },
	{ label: "1 day", value: String(24 * 60 * 60 * 1000) },
	{ label: "7 days", value: String(7 * 24 * 60 * 60 * 1000) },
	{ label: "30 days", value: String(30 * 24 * 60 * 60 * 1000) },
];

const DEFAULT_VALUES: FormValues = {
	name: "",
	prefix: "",
	expiresIn: null,
	organizationId: "",
	rateLimitEnabled: false,
	rateLimitTimeWindow: null,
	rateLimitMax: null,
	remaining: null,
	refillAmount: null,
	refillInterval: null,
};

/** A select over numeric values, stored as numbers (or null) in the form. */
const NumberSelect = ({
	control,
	name,
	label,
	description,
	options,
	placeholder,
	fallback,
	optional,
}: {
	control: Control<FormValues>;
	name: NumberField;
	label: string;
	description?: string;
	options: Option[];
	placeholder?: string;
	/** Shown when the value is empty. */
	fallback?: string;
	optional?: boolean;
}) => (
	<RhfCustom
		control={control}
		name={name}
		label={label}
		description={description}
		optional={optional}
		render={({ value, onChange, invalid }) => {
			const current = value == null ? fallback : String(value);
			return (
				<Select
					selectedOption={options.find((o) => o.value === current) ?? null}
					onChange={({ detail }) =>
						onChange(Number.parseInt(detail.selectedOption.value ?? "", 10))
					}
					options={options}
					placeholder={placeholder}
					invalid={invalid}
				/>
			);
		}}
	/>
);

/** A number input where an empty value means "not set" (null). */
const NumberInput = ({
	control,
	name,
	label,
	description,
	placeholder,
	optional,
}: {
	control: Control<FormValues>;
	name: NumberField;
	label: string;
	description?: string;
	placeholder?: string;
	optional?: boolean;
}) => (
	<RhfCustom
		control={control}
		name={name}
		label={label}
		description={description}
		optional={optional}
		render={({ value, onChange, onBlur, invalid }) => (
			<Input
				type="number"
				inputMode="numeric"
				value={value == null ? "" : String(value)}
				onChange={({ detail }) =>
					onChange(detail.value ? Number.parseInt(detail.value, 10) : null)
				}
				onBlur={onBlur}
				placeholder={placeholder}
				invalid={invalid}
			/>
		)}
	/>
);

export const AddApiKey = () => {
	const [open, setOpen] = useState(false);
	const [showSuccessModal, setShowSuccessModal] = useState(false);
	const [newApiKey, setNewApiKey] = useState("");
	const { refetch } = api.user.get.useQuery();
	const { data: organizations } = api.organization.all.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const createApiKey = api.user.createApiKey.useMutation({
		onSuccess: (data) => {
			if (!data) return;

			setNewApiKey(data.key);
			setOpen(false);
			setShowSuccessModal(true);
			form.reset();
			void refetch();
		},
	});

	const form = useForm<FormValues>({
		resolver: zodResolver(formSchema),
		defaultValues: DEFAULT_VALUES,
	});

	const rateLimitEnabled = form.watch("rateLimitEnabled");

	const onSubmit = form.handleSubmit((values) => {
		createApiKey.mutate({
			name: values.name,
			expiresIn: values.expiresIn || undefined,
			prefix: values.prefix || undefined,
			metadata: {
				organizationId: values.organizationId,
			},
			rateLimitEnabled: values.rateLimitEnabled,
			rateLimitTimeWindow: values.rateLimitTimeWindow || undefined,
			rateLimitMax: values.rateLimitMax || undefined,
			remaining: values.remaining || undefined,
			refillAmount: values.refillAmount || undefined,
			refillInterval: values.refillInterval || undefined,
		});
	});

	const openModal = () => {
		createApiKey.reset();
		setOpen(true);
	};

	const organizationOptions = (organizations ?? []).map((org) => ({
		value: org.id,
		label: org.name,
	}));

	return (
		<>
			<Button variant="primary" onClick={openModal}>
				Generate API key
			</Button>
			<Modal
				visible={open}
				onDismiss={() => setOpen(false)}
				size="medium"
				header={
					<Header description="Create a key for the API. You can set an expiration and a custom prefix to keep keys organized.">
						Generate API key
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel="Generate"
						onPrimary={() => void onSubmit()}
						loading={createApiKey.isPending}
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
						{createApiKey.error && (
							<Alert type="error" header="Couldn't generate the API key">
								{createApiKey.error.message}
							</Alert>
						)}
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							constraintText={`Maximum ${API_KEY_NAME_MAX_LENGTH} characters.`}
							placeholder="My API key"
							autoFocus
						/>
						<RhfInput
							control={form.control}
							name="prefix"
							label="Prefix"
							optional
							placeholder="my_app"
						/>
						<NumberSelect
							control={form.control}
							name="expiresIn"
							label="Expiration"
							options={EXPIRATION_OPTIONS}
							fallback="0"
						/>
						<RhfSelect
							control={form.control}
							name="organizationId"
							label="Organization"
							options={organizationOptions}
							placeholder="Choose an organization"
							filtering={organizationOptions.length > 8}
						/>

						<SpaceBetween size="m">
							<Header variant="h3">Rate limiting</Header>
							{isCloud ? (
								<Box variant="p" color="text-body-secondary">
									API keys are limited to 300 requests per minute.
								</Box>
							) : (
								<>
									<RhfToggle
										control={form.control}
										name="rateLimitEnabled"
										label="Enable rate limiting"
										description="Limit the number of requests within a time window."
									/>
									{rateLimitEnabled && (
										<>
											<NumberSelect
												control={form.control}
												name="rateLimitTimeWindow"
												label="Time window"
												description="The duration in which requests are counted."
												options={TIME_WINDOW_OPTIONS}
												placeholder="Choose a time window"
											/>
											<NumberInput
												control={form.control}
												name="rateLimitMax"
												label="Maximum requests"
												description="Maximum number of requests allowed within the time window."
												placeholder="100"
											/>
										</>
									)}
								</>
							)}
						</SpaceBetween>

						<SpaceBetween size="m">
							<Header variant="h3">Request limiting</Header>
							<NumberInput
								control={form.control}
								name="remaining"
								label="Total request limit"
								description="Total number of requests allowed. Leave empty for unlimited."
								placeholder="Unlimited"
								optional
							/>
							<NumberInput
								control={form.control}
								name="refillAmount"
								label="Refill amount"
								description="Number of requests to add on each refill."
								placeholder="Amount to refill"
								optional
							/>
							<NumberSelect
								control={form.control}
								name="refillInterval"
								label="Refill interval"
								description="How often to refill the request limit."
								options={REFILL_INTERVAL_OPTIONS}
								placeholder="Choose a refill interval"
								optional
							/>
						</SpaceBetween>
					</SpaceBetween>
				</form>
			</Modal>

			<Modal
				visible={showSuccessModal}
				onDismiss={() => setShowSuccessModal(false)}
				size="medium"
				header="API key generated"
				footer={
					<ModalFooter
						onCancel={() => setShowSuccessModal(false)}
						cancelLabel="Close"
					/>
				}
			>
				<SpaceBetween size="l">
					<Alert type="warning">
						Copy your API key now. You won't be able to see it again.
					</Alert>
					<div className="break-all">
						<CopyToClipboard
							variant="inline"
							textToCopy={newApiKey}
							copyButtonAriaLabel="Copy API key"
							copySuccessText="API key copied"
							copyErrorText="Couldn't copy the API key"
						/>
					</div>
				</SpaceBetween>
			</Modal>
		</>
	);
};
