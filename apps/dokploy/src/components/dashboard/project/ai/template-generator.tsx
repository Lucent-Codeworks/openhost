import Alert from "@cloudscape-design/components/alert";
import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import Textarea from "@cloudscape-design/components/textarea";
import Tiles from "@cloudscape-design/components/tiles";
import Wizard from "@cloudscape-design/components/wizard";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { notify } from "~/components/console/notify";
import { CodeEditor } from "~/components/shared/code-editor";
import { warnSkippedDomains } from "~/components/shared/skipped-domains-toast";
import { api, type RouterOutputs } from "~/utils/api";
import {
	HOST_SERVER,
	toServerId,
	useServerOptions,
} from "../new-service-fields";

type Variant = RouterOutputs["ai"]["suggest"][number];

const EXAMPLES = [
	"Make a personal blog",
	"Add a photo studio portfolio",
	"Create a personal ad blocker",
	"Build a social media dashboard",
	"Open-source alternative to Sendgrid",
];

interface Props {
	environmentId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const TemplateGenerator = ({
	environmentId,
	open,
	onOpenChange,
}: Props) => {
	const navigate = useNavigate();
	const utils = api.useUtils();
	const { data: aiSettings } = api.ai.getAll.useQuery();
	const { options: serverOptions, hasServers } = useServerOptions();
	const suggest = api.ai.suggest.useMutation();
	const deploy = api.ai.deploy.useMutation();

	const [step, setStep] = useState(0);
	const [aiId, setAiId] = useState("");
	const [userInput, setUserInput] = useState("");
	const [server, setServer] = useState(HOST_SERVER);
	const [suggestedFor, setSuggestedFor] = useState("");
	const [suggestions, setSuggestions] = useState<Variant[]>([]);
	const [variant, setVariant] = useState<Variant | null>(null);
	const [stepError, setStepError] = useState<string>();

	const providers = (aiSettings ?? []).filter((ai) => ai.isEnabled);
	const providerOptions = providers.map((ai) => ({
		value: ai.aiId,
		label: ai.name,
		description: ai.model,
	}));
	const serverId = toServerId(server);
	const serverLabel =
		serverOptions.find((option) => option.value === server)?.label ??
		"This server";

	const reset = () => {
		setStep(0);
		setUserInput("");
		setSuggestedFor("");
		setSuggestions([]);
		setVariant(null);
		setStepError(undefined);
		suggest.reset();
	};

	const close = () => {
		onOpenChange(false);
		reset();
	};

	const update = (patch: Partial<Variant>) =>
		setVariant((current) => (current ? { ...current, ...patch } : current));

	const loadSuggestions = async () => {
		const key = `${aiId}|${serverId ?? ""}|${userInput}`;
		if (key === suggestedFor && suggestions.length) return true;
		try {
			const data = await suggest.mutateAsync({
				aiId,
				serverId,
				input: userInput,
			});
			setSuggestions(data ?? []);
			setVariant(null);
			setSuggestedFor(key);
			return true;
		} catch (error) {
			setStepError(
				error instanceof Error ? error.message : "Couldn't generate variants.",
			);
			return false;
		}
	};

	const onNavigate = async (requested: number) => {
		setStepError(undefined);
		if (requested <= step) {
			setStep(requested);
			return;
		}
		if (step === 0) {
			if (!aiId || !userInput.trim()) {
				setStepError("Choose a provider and describe what you need.");
				return;
			}
			if (!(await loadSuggestions())) return;
		}
		if (step >= 1 && requested >= 2 && !variant) {
			setStepError("Choose a variant to continue.");
			return;
		}
		setStep(requested);
	};

	const onSubmit = async () => {
		if (!variant) return;
		try {
			const result = await deploy.mutateAsync({
				environmentId,
				id: variant.id,
				name: variant.name,
				description: variant.shortDescription,
				dockerCompose: variant.dockerCompose,
				envVariables: variant.envVariables
					.map((env) => `${env.name}=${env.value}`)
					.join("\n"),
				domains: variant.domains,
				serverId,
				configFiles: variant.configFiles ?? [],
			});
			notify("success", { header: `Compose ${variant.name} created` });
			warnSkippedDomains(result.skippedDomains);
			await utils.environment.one.invalidate({ environmentId });
			close();
		} catch (error) {
			setStepError(
				error instanceof Error ? error.message : "Couldn't create the compose.",
			);
		}
	};

	return (
		<Modal visible={open} onDismiss={close} size="max" header="AI assistant">
			{!providers.length ? (
				<Alert
					type="info"
					header="No AI provider is enabled"
					action={
						<Button
							onClick={() => {
								close();
								navigate({ to: "/dashboard/settings/ai" });
							}}
						>
							Open AI settings
						</Button>
					}
				>
					Add and enable a provider to generate templates from a description.
				</Alert>
			) : (
				<Wizard
					activeStepIndex={step}
					isLoadingNextStep={suggest.isPending || deploy.isPending}
					onNavigate={({ detail }) => onNavigate(detail.requestedStepIndex)}
					onCancel={close}
					onSubmit={onSubmit}
					submitButtonText="Create compose"
					i18nStrings={{
						stepNumberLabel: (n) => `Step ${n}`,
						collapsedStepsLabel: (n, total) => `Step ${n} of ${total}`,
						navigationAriaLabel: "Steps",
						cancelButton: "Cancel",
						previousButton: "Previous",
						nextButton: "Next",
					}}
					steps={[
						{
							title: "Describe your needs",
							errorText: step === 0 ? stepError : undefined,
							content: (
								<Container>
									<SpaceBetween size="l">
										<FormField label="AI provider">
											<Select
												selectedOption={
													providerOptions.find((o) => o.value === aiId) ?? null
												}
												onChange={({ detail }) =>
													setAiId(detail.selectedOption.value ?? "")
												}
												options={providerOptions}
												placeholder="Choose a provider"
											/>
										</FormField>
										<FormField
											label="What do you want to run?"
											description="Describe the app, its purpose and any features it needs."
											secondaryControl={
												<SpaceBetween direction="horizontal" size="xs">
													{EXAMPLES.map((example) => (
														<Button
															key={example}
															variant="inline-link"
															onClick={() => setUserInput(example)}
														>
															{example}
														</Button>
													))}
												</SpaceBetween>
											}
										>
											<Textarea
												value={userInput}
												onChange={({ detail }) => setUserInput(detail.value)}
												rows={4}
												placeholder="A self-hosted wiki with full-text search and SSO"
											/>
										</FormField>
										{hasServers && (
											<FormField label="Server">
												<Select
													selectedOption={
														serverOptions.find((o) => o.value === server) ??
														null
													}
													onChange={({ detail }) =>
														setServer(
															detail.selectedOption.value ?? HOST_SERVER,
														)
													}
													options={serverOptions}
												/>
											</FormField>
										)}
									</SpaceBetween>
								</Container>
							),
						},
						{
							title: "Choose a variant",
							errorText: step === 1 ? stepError : undefined,
							content: (
								<SpaceBetween size="l">
									<Container header={<Header variant="h2">Variants</Header>}>
										{suggestions.length ? (
											<Tiles
												value={variant?.id ?? null}
												onChange={({ detail }) =>
													setVariant(
														suggestions.find((s) => s.id === detail.value) ??
															null,
													)
												}
												items={suggestions.map((s) => ({
													value: s.id,
													label: s.name,
													description: s.shortDescription,
												}))}
											/>
										) : (
											<Box color="text-status-inactive">
												No variants were suggested. Go back and try a different
												description.
											</Box>
										)}
									</Container>
									{variant && (
										<VariantEditor variant={variant} update={update} />
									)}
								</SpaceBetween>
							),
						},
						{
							title: "Review and create",
							errorText: step === 2 ? stepError : undefined,
							content: variant && (
								<SpaceBetween size="l">
									<Container header={<Header variant="h2">Details</Header>}>
										<KeyValuePairs
											columns={3}
											items={[
												{ label: "Name", value: variant.name },
												{ label: "Server", value: serverLabel },
												{
													label: "Domains",
													value: variant.domains.length
														? variant.domains
																.map(
																	(d) =>
																		`${d.host} → ${d.serviceName}:${d.port}`,
																)
																.join(", ")
														: "None",
												},
											]}
										/>
									</Container>
									<Container
										header={<Header variant="h2">Docker compose</Header>}
									>
										<CodeEditor
											lineWrapping
											value={variant.dockerCompose}
											disabled
										/>
									</Container>
									<Container
										header={
											<Header
												variant="h2"
												counter={`(${variant.envVariables.length})`}
											>
												Environment variables
											</Header>
										}
									>
										{variant.envVariables.length ? (
											<KeyValuePairs
												columns={2}
												items={variant.envVariables.map((env) => ({
													label: env.name,
													value: env.value || "-",
												}))}
											/>
										) : (
											<Box color="text-status-inactive">None</Box>
										)}
									</Container>
								</SpaceBetween>
							),
						},
					]}
				/>
			)}
			{suggest.isPending && (
				<Box margin={{ top: "m" }} color="text-status-inactive">
					<Spinner /> Generating variants for “{userInput}”…
				</Box>
			)}
		</Modal>
	);
};

const VariantEditor = ({
	variant,
	update,
}: {
	variant: Variant;
	update: (patch: Partial<Variant>) => void;
}) => {
	const setEnv = (index: number, patch: Partial<Variant["envVariables"][0]>) =>
		update({
			envVariables: variant.envVariables.map((env, i) =>
				i === index ? { ...env, ...patch } : env,
			),
		});
	const setDomain = (index: number, patch: Partial<Variant["domains"][0]>) =>
		update({
			domains: variant.domains.map((domain, i) =>
				i === index ? { ...domain, ...patch } : domain,
			),
		});

	return (
		<Container
			header={
				<Header variant="h2" description={variant.shortDescription}>
					{variant.name}
				</Header>
			}
		>
			<SpaceBetween size="m">
				<ExpandableSection headerText="Description">
					<Box variant="div" fontSize="body-s">
						<ReactMarkdown>{variant.description}</ReactMarkdown>
					</Box>
				</ExpandableSection>
				<ExpandableSection headerText="Docker compose" defaultExpanded>
					<CodeEditor
						lineWrapping
						value={variant.dockerCompose}
						onChange={(value) => update({ dockerCompose: value })}
					/>
				</ExpandableSection>
				<ExpandableSection
					headerText="Environment variables"
					headerCounter={`(${variant.envVariables.length})`}
				>
					<AttributeEditor
						items={variant.envVariables}
						onAddButtonClick={() =>
							update({
								envVariables: [
									...variant.envVariables,
									{ name: "", value: "" },
								],
							})
						}
						onRemoveButtonClick={({ detail }) =>
							update({
								envVariables: variant.envVariables.filter(
									(_, i) => i !== detail.itemIndex,
								),
							})
						}
						addButtonText="Add variable"
						removeButtonText="Remove"
						empty="No environment variables."
						definition={[
							{
								label: "Name",
								control: (env, index) => (
									<Input
										value={env.name}
										onChange={({ detail }) =>
											setEnv(index, { name: detail.value })
										}
									/>
								),
							},
							{
								label: "Value",
								control: (env, index) => (
									<Input
										value={env.value}
										onChange={({ detail }) =>
											setEnv(index, { value: detail.value })
										}
									/>
								),
							},
						]}
					/>
				</ExpandableSection>
				<ExpandableSection
					headerText="Domains"
					headerCounter={`(${variant.domains.length})`}
				>
					<AttributeEditor
						items={variant.domains}
						onAddButtonClick={() =>
							update({
								domains: [
									...variant.domains,
									{ host: "", port: 80, serviceName: "" },
								],
							})
						}
						onRemoveButtonClick={({ detail }) =>
							update({
								domains: variant.domains.filter(
									(_, i) => i !== detail.itemIndex,
								),
							})
						}
						addButtonText="Add domain"
						removeButtonText="Remove"
						empty="No domains."
						definition={[
							{
								label: "Host",
								control: (domain, index) => (
									<Input
										value={domain.host}
										onChange={({ detail }) =>
											setDomain(index, { host: detail.value })
										}
									/>
								),
							},
							{
								label: "Port",
								control: (domain, index) => (
									<Input
										type="number"
										value={String(domain.port)}
										onChange={({ detail }) =>
											setDomain(index, { port: Number(detail.value) })
										}
									/>
								),
							},
							{
								label: "Service",
								control: (domain, index) => (
									<Input
										value={domain.serviceName}
										onChange={({ detail }) =>
											setDomain(index, { serviceName: detail.value })
										}
									/>
								),
							},
						]}
					/>
				</ExpandableSection>
				<ExpandableSection
					headerText="Configuration files"
					headerCounter={`(${variant.configFiles?.length ?? 0})`}
				>
					{variant.configFiles?.length ? (
						<SpaceBetween size="m">
							{variant.configFiles.map((file, index) => (
								<FormField key={file.filePath} label={file.filePath}>
									<CodeEditor
										lineWrapping
										value={file.content}
										onChange={(content) =>
											update({
												configFiles: variant.configFiles?.map((f, i) =>
													i === index ? { ...f, content } : f,
												),
											})
										}
									/>
								</FormField>
							))}
						</SpaceBetween>
					) : (
						<Box color="text-status-inactive">
							No configuration files; everything is set through environment
							variables.
						</Box>
					)}
				</ExpandableSection>
			</SpaceBetween>
		</Container>
	);
};
