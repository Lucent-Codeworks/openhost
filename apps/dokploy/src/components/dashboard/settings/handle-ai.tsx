import Autosuggest from "@cloudscape-design/components/autosuggest";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfCustom, RhfInput, RhfToggle } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";

const AI_PROVIDERS = [
	{ name: "OpenAI", apiUrl: "https://api.openai.com/v1" },
	{ name: "Anthropic", apiUrl: "https://api.anthropic.com/v1" },
	{
		name: "Google Gemini",
		apiUrl: "https://generativelanguage.googleapis.com/v1beta",
	},
	{ name: "Mistral", apiUrl: "https://api.mistral.ai/v1" },
	{ name: "Cohere", apiUrl: "https://api.cohere.ai/v2" },
	{ name: "Perplexity", apiUrl: "https://api.perplexity.ai" },
	{ name: "DeepInfra", apiUrl: "https://api.deepinfra.com/v1/openai" },
	{ name: "Ollama", apiUrl: "http://localhost:11434" },
	{ name: "OpenRouter", apiUrl: "https://openrouter.ai/api/v1" },
	{ name: "Z.AI", apiUrl: "https://api.z.ai/api/paas/v4" },
	{ name: "MiniMax", apiUrl: "https://api.minimax.io/v1" },
] as const;

const Schema = z.object({
	name: z.string().min(1, { message: "Name is required" }),
	apiUrl: z.string().url({ message: "Please enter a valid URL" }),
	apiKey: z.string(),
	model: z.string().min(1, { message: "Model is required" }),
	isEnabled: z.boolean(),
});

type Schema = z.infer<typeof Schema>;

interface Props {
	aiId?: string;
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleAi = ({ aiId, children, open, onOpenChange }: Props) => {
	const utils = api.useUtils();
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};

	const { data, refetch } = api.ai.one.useQuery(
		{ aiId: aiId || "" },
		{ enabled: !!aiId },
	);
	const { data: customProviders } = api.ai.getCustomProviders.useQuery();
	const hasCustomProviders = (customProviders?.length ?? 0) > 0;
	const providerOptions: { name: string; apiUrl: string }[] = hasCustomProviders
		? (customProviders ?? [])
		: [...AI_PROVIDERS];
	const { mutateAsync, isPending } = aiId
		? api.ai.update.useMutation()
		: api.ai.create.useMutation();

	const form = useForm<Schema>({
		resolver: zodResolver(Schema),
		defaultValues: {
			name: "",
			apiUrl: "",
			apiKey: "",
			model: "",
			isEnabled: true,
		},
	});

	useEffect(() => {
		if (data) {
			form.reset({
				name: data.name ?? "",
				apiUrl: data.apiUrl ?? "https://api.openai.com/v1",
				apiKey: data.apiKey ?? "",
				model: data.model ?? "",
				isEnabled: data.isEnabled ?? true,
			});
		}
	}, [form, data]);

	const apiUrl = form.watch("apiUrl");
	const apiKey = form.watch("apiKey");
	const model = form.watch("model");

	// Any Ollama instance on the default port 11434 is treated as no-auth
	// (covers localhost and self-hosted LAN deployments). Ollama Cloud
	// (ollama.com on 443) falls through and requires an API key.
	const isLocalOllama = apiUrl.includes(":11434");
	const {
		data: models,
		isFetching: isLoadingModels,
		error: modelsError,
	} = api.ai.getModels.useQuery(
		{ apiUrl: apiUrl ?? "", apiKey: apiKey ?? "", ...(aiId ? { aiId } : {}) },
		{ enabled: isOpen && !!apiUrl && (isLocalOllama || !!apiKey) },
	);

	const test = api.ai.testConnection.useMutation({
		onSuccess: () => notify("success", { header: "Connection works" }),
		onError: (error) =>
			notify("error", { header: "Connection failed", content: error.message }),
	});

	const onSubmit = form.handleSubmit(async (values) => {
		try {
			await mutateAsync({ ...values, aiId: aiId || "" });
			utils.ai.getAll.invalidate();
			notify("success", { header: "AI settings saved" });
			refetch();
			setOpen(false);
		} catch (error) {
			notify("error", {
				header: "Couldn't save AI settings",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	});

	const presetOptions = providerOptions.map((p) => ({
		value: p.apiUrl,
		label: p.name,
		description: p.apiUrl,
	}));
	const clearModel = () => {
		if (form.getValues("model")) form.setValue("model", "");
	};

	const c = form.control;

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setOpen(true)}>{children}</Trigger>
			) : (
				!aiId &&
				open === undefined && (
					<Button variant="primary" onClick={() => setOpen(true)}>
						Add AI configuration
					</Button>
				)
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setOpen(false)}
				header={aiId ? "Edit AI configuration" : "Add AI configuration"}
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel={aiId ? "Save" : "Add"}
						onPrimary={onSubmit}
						loading={isPending}
						extra={
							<Button
								iconName="share"
								disabled={!apiUrl || !model}
								loading={test.isPending}
								onClick={() =>
									test.mutate({
										apiUrl,
										apiKey,
										model,
										...(aiId ? { aiId } : {}),
									})
								}
							>
								Test connection
							</Button>
						}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						onSubmit();
					}}
				>
					<SpaceBetween size="l">
						{modelsError && (
							<AlertBlock type="error">{modelsError.message}</AlertBlock>
						)}
						<FormField
							label="Provider"
							description={
								hasCustomProviders
									? "Choose one of your organization's providers."
									: "Fills in the name and URL, or configure them yourself below."
							}
						>
							<Select
								placeholder="Choose a provider"
								selectedOption={
									presetOptions.find((o) => o.value === apiUrl) ?? null
								}
								onChange={({ detail }) => {
									const provider = providerOptions.find(
										(p) => p.apiUrl === detail.selectedOption.value,
									);
									if (provider) {
										form.setValue("name", provider.name);
										form.setValue("apiUrl", provider.apiUrl);
										form.setValue("model", "");
									}
								}}
								options={presetOptions}
							/>
						</FormField>
						<RhfInput
							control={c}
							name="name"
							label="Name"
							description="Identifies this configuration."
							placeholder="My OpenAI config"
						/>
						<RhfCustom
							control={c}
							name="apiUrl"
							label="API URL"
							description={
								hasCustomProviders
									? "Set by your organization's providers."
									: "The base URL of the provider's API."
							}
							render={({ value, onChange, invalid }) => (
								<Input
									value={String(value ?? "")}
									invalid={invalid}
									disabled={hasCustomProviders}
									placeholder="https://api.openai.com/v1"
									onChange={({ detail }) => {
										onChange(detail.value);
										clearModel();
									}}
								/>
							)}
						/>
						{!isLocalOllama && (
							<RhfCustom
								control={c}
								name="apiKey"
								label="API key"
								render={({ value, onChange }) => (
									<Input
										type="password"
										value={String(value ?? "")}
										placeholder="sk-..."
										onChange={({ detail }) => {
											onChange(detail.value);
											clearModel();
										}}
									/>
								)}
							/>
						)}
						<RhfCustom
							control={c}
							name="model"
							label="Model"
							description="Pick a model from the provider or type a custom name."
							render={({ value, onChange }) => (
								<Autosuggest
									value={String(value ?? "")}
									onChange={({ detail }) => onChange(detail.value)}
									options={(models ?? []).map((m) => ({ value: m.id }))}
									placeholder="gpt-4o"
									statusType={isLoadingModels ? "loading" : "finished"}
									loadingText="Loading models"
									enteredTextLabel={(v) => `Use "${v}"`}
									empty="No models found"
								/>
							)}
						/>
						<RhfToggle
							control={c}
							name="isEnabled"
							label="Enable AI features"
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
