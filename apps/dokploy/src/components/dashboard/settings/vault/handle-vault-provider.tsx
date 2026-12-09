import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tiles from "@cloudscape-design/components/tiles";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { vaultProviderIcons } from "~/components/icons/vault-provider-icons";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfCustom, RhfInput, RhfSelect } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const providerLabels = {
	hashicorp: "HashiCorp Vault / OpenBao",
	infisical: "Infisical",
	aws: "AWS Secrets Manager",
	"aws-parameter-store": "AWS Parameter Store",
	doppler: "Doppler",
	azure: "Azure Key Vault",
	scaleway: "Scaleway Secret Manager",
	phase: "Phase",
} as const;

type ProviderType = keyof typeof providerLabels;

const VaultProviderSchema = z
	.object({
		name: z
			.string()
			.min(1, { message: "Name is required" })
			.regex(/^[a-zA-Z0-9_-]+$/, {
				message:
					"Only letters, numbers, dashes and underscores (used in ${{vault.<name>.<secret>}})",
			}),
		providerType: z.enum([
			"hashicorp",
			"infisical",
			"aws",
			"aws-parameter-store",
			"doppler",
			"azure",
			"scaleway",
			"phase",
		]),
		url: z.string(),
		token: z.string(),
		namespace: z.string(),
		mount: z.string(),
		siteUrl: z.string(),
		clientId: z.string(),
		clientSecret: z.string(),
		projectId: z.string(),
		environmentSlug: z.string(),
		secretPath: z.string(),
		region: z.string(),
		accessKeyId: z.string(),
		secretAccessKey: z.string(),
		parameterPath: z.string(),
		serviceToken: z.string(),
		awsEndpoint: z.string(),
		vaultUri: z.string(),
		tenantId: z.string(),
		azureClientId: z.string(),
		azureClientSecret: z.string(),
		dopplerProject: z.string(),
		dopplerConfig: z.string(),
		scalewayRegion: z.string(),
		scalewayProjectId: z.string(),
		scalewaySecretKey: z.string(),
		scalewayApiUrl: z.string(),
		phaseToken: z.string(),
		phaseAppId: z.string(),
		phaseEnv: z.string(),
		phasePath: z.string(),
		phaseApiUrl: z.string(),
		assignments: z.array(
			z.object({
				projectId: z.string(),
				environmentIds: z.array(z.string()),
			}),
		),
	})
	.superRefine((data, ctx) => {
		const isValidUrl = (value: string) => {
			try {
				new URL(value);
				return true;
			} catch {
				return false;
			}
		};

		if (
			data.providerType === "hashicorp" &&
			data.url &&
			!isValidUrl(data.url)
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Enter a valid URL (e.g. https://vault.example.com:8200)",
				path: ["url"],
			});
		}
		if (
			data.providerType === "azure" &&
			data.vaultUri &&
			!isValidUrl(data.vaultUri)
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Enter a valid URL (e.g. https://my-vault.vault.azure.net)",
				path: ["vaultUri"],
			});
		}
		if (
			(data.providerType === "aws" ||
				data.providerType === "aws-parameter-store") &&
			data.awsEndpoint &&
			!isValidUrl(data.awsEndpoint)
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Enter a valid URL",
				path: ["awsEndpoint"],
			});
		}
		if (
			data.providerType === "aws-parameter-store" &&
			data.parameterPath &&
			!data.parameterPath.trim().startsWith("/")
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Parameter discovery path must start with /",
				path: ["parameterPath"],
			});
		}
		if (
			data.providerType === "scaleway" &&
			data.scalewayApiUrl &&
			!isValidUrl(data.scalewayApiUrl)
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Enter a valid URL (e.g. https://api.scaleway.com)",
				path: ["scalewayApiUrl"],
			});
		}
		if (
			data.providerType === "infisical" &&
			data.siteUrl &&
			!isValidUrl(data.siteUrl)
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Enter a valid URL (e.g. https://app.infisical.com)",
				path: ["siteUrl"],
			});
		}
		if (
			data.providerType === "phase" &&
			data.phaseApiUrl &&
			!isValidUrl(data.phaseApiUrl)
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Enter a valid URL (e.g. https://api.phase.dev)",
				path: ["phaseApiUrl"],
			});
		}

		const required: Partial<
			Record<ProviderType, [keyof typeof data, string][]>
		> = {
			hashicorp: [
				["url", "Vault URL is required"],
				["token", "Token is required"],
				["mount", "Mount is required"],
			],
			infisical: [
				["siteUrl", "Site URL is required"],
				["clientId", "Client ID is required"],
				["clientSecret", "Client Secret is required"],
				["projectId", "Project ID is required"],
				["environmentSlug", "Environment is required"],
			],
			aws: [
				["region", "Region is required"],
				["accessKeyId", "Access Key ID is required"],
				["secretAccessKey", "Secret Access Key is required"],
			],
			"aws-parameter-store": [
				["region", "Region is required"],
				["accessKeyId", "Access Key ID is required"],
				["secretAccessKey", "Secret Access Key is required"],
			],
			doppler: [["serviceToken", "Service Token is required"]],
			azure: [
				["vaultUri", "Vault URI is required"],
				["tenantId", "Tenant ID is required"],
				["azureClientId", "Client ID is required"],
				["azureClientSecret", "Client Secret is required"],
			],
			scaleway: [
				["scalewayRegion", "Region is required"],
				["scalewayProjectId", "Project ID is required"],
				["scalewaySecretKey", "Secret Key is required"],
			],
			phase: [
				["phaseToken", "Service Account REST API token is required"],
				["phaseAppId", "App ID is required"],
				["phaseEnv", "Environment is required"],
			],
		};

		for (const [field, message] of required[data.providerType] ?? []) {
			if (!data[field]) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					message,
					path: [field],
				});
			}
		}

		if (
			data.providerType === "doppler" &&
			data.serviceToken &&
			!data.serviceToken.startsWith("dp.st.") &&
			data.serviceToken !== "********"
		) {
			for (const field of ["dopplerProject", "dopplerConfig"] as const) {
				if (!data[field]) {
					ctx.addIssue({
						code: z.ZodIssueCode.custom,
						message: "Required for personal/CLI tokens (dp.pt. / dp.ct.)",
						path: [field],
					});
				}
			}
		}
	});

type VaultProviderForm = z.infer<typeof VaultProviderSchema>;

const defaultValues: VaultProviderForm = {
	name: "",
	providerType: "hashicorp",
	url: "",
	token: "",
	namespace: "",
	mount: "secret",
	siteUrl: "https://app.infisical.com",
	clientId: "",
	clientSecret: "",
	projectId: "",
	environmentSlug: "",
	secretPath: "/",
	region: "",
	accessKeyId: "",
	secretAccessKey: "",
	parameterPath: "",
	serviceToken: "",
	awsEndpoint: "",
	vaultUri: "",
	tenantId: "",
	azureClientId: "",
	azureClientSecret: "",
	dopplerProject: "",
	dopplerConfig: "",
	scalewayRegion: "fr-par",
	scalewayProjectId: "",
	scalewaySecretKey: "",
	scalewayApiUrl: "https://api.scaleway.com",
	phaseToken: "",
	phaseAppId: "",
	phaseEnv: "",
	phasePath: "/",
	phaseApiUrl: "https://api.phase.dev",
	assignments: [],
};

const buildConfig = (data: VaultProviderForm) => {
	switch (data.providerType) {
		case "hashicorp":
			return {
				providerType: "hashicorp" as const,
				url: data.url,
				token: data.token,
				namespace: data.namespace || undefined,
				mount: data.mount || "secret",
			};
		case "infisical":
			return {
				providerType: "infisical" as const,
				siteUrl: data.siteUrl || "https://app.infisical.com",
				clientId: data.clientId,
				clientSecret: data.clientSecret,
				projectId: data.projectId,
				environmentSlug: data.environmentSlug,
				secretPath: data.secretPath || "/",
			};
		case "aws":
			return {
				providerType: "aws" as const,
				region: data.region,
				accessKeyId: data.accessKeyId,
				secretAccessKey: data.secretAccessKey,
				endpoint: data.awsEndpoint || undefined,
			};
		case "aws-parameter-store":
			return {
				providerType: "aws-parameter-store" as const,
				region: data.region,
				accessKeyId: data.accessKeyId,
				secretAccessKey: data.secretAccessKey,
				endpoint: data.awsEndpoint || undefined,
				parameterPath: data.parameterPath.trim() || undefined,
			};
		case "doppler":
			return {
				providerType: "doppler" as const,
				serviceToken: data.serviceToken,
				project: data.dopplerProject || undefined,
				config: data.dopplerConfig || undefined,
			};
		case "azure":
			return {
				providerType: "azure" as const,
				vaultUri: data.vaultUri,
				tenantId: data.tenantId,
				clientId: data.azureClientId,
				clientSecret: data.azureClientSecret,
			};
		case "scaleway":
			return {
				providerType: "scaleway" as const,
				region: data.scalewayRegion || "fr-par",
				projectId: data.scalewayProjectId,
				secretKey: data.scalewaySecretKey,
				apiUrl: data.scalewayApiUrl || "https://api.scaleway.com",
			};
		case "phase":
			return {
				providerType: "phase" as const,
				token: data.phaseToken,
				appId: data.phaseAppId,
				env: data.phaseEnv,
				path: data.phasePath || "/",
				apiUrl: data.phaseApiUrl || "https://api.phase.dev",
			};
	}
};

const extractErrorMessage = (err: unknown) => {
	if (!(err instanceof Error)) return undefined;
	try {
		const issues = JSON.parse(err.message) as { message?: string }[];
		if (Array.isArray(issues)) {
			return issues
				.map((issue) => issue.message)
				.filter(Boolean)
				.join(", ");
		}
	} catch {}
	return err.message;
};

const Code = ({ children }: { children: ReactNode }) => (
	<Box variant="code" display="inline">
		{children}
	</Box>
);

const Hint = ({ children }: { children: ReactNode }) => (
	<Box variant="small" color="text-body-secondary" display="block">
		{children}
	</Box>
);

interface Props {
	vaultProviderId?: string;
	/** Replaces the default trigger button. */
	children?: ReactNode;
	/** Controlled mode; no trigger is rendered when `open` is set without children. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleVaultProvider = ({
	vaultProviderId,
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
	const [testError, setTestError] = useState<string | null>(null);

	const { data: provider } = api.vaultProvider.one.useQuery(
		{ vaultProviderId: vaultProviderId || "" },
		{ enabled: !!vaultProviderId && isOpen },
	);

	const { mutateAsync, isPending, error } = vaultProviderId
		? api.vaultProvider.update.useMutation()
		: api.vaultProvider.create.useMutation();

	const { mutateAsync: testConnection, isPending: isTesting } =
		api.vaultProvider.testConnection.useMutation();

	const form = useForm<VaultProviderForm>({
		defaultValues,
		resolver: zodResolver(VaultProviderSchema),
	});

	const providerType = form.watch("providerType");
	const assignments = form.watch("assignments");
	const { data: orgProjects } = api.project.all.useQuery();

	const setAssignments = (
		next: { projectId: string; environmentIds: string[] }[],
	) => form.setValue("assignments", next, { shouldValidate: true });

	const toggleProject = (targetProjectId: string) => {
		const exists = assignments.some((a) => a.projectId === targetProjectId);
		setAssignments(
			exists
				? assignments.filter((a) => a.projectId !== targetProjectId)
				: [...assignments, { projectId: targetProjectId, environmentIds: [] }],
		);
	};

	const toggleEnvironment = (
		targetProjectId: string,
		environmentId: string,
	) => {
		setAssignments(
			assignments.map((a) => {
				if (a.projectId !== targetProjectId) return a;
				const has = a.environmentIds.includes(environmentId);
				return {
					...a,
					environmentIds: has
						? a.environmentIds.filter((e) => e !== environmentId)
						: [...a.environmentIds, environmentId],
				};
			}),
		);
	};

	useEffect(() => {
		if (isOpen) setTestError(null);
	}, [isOpen]);

	useEffect(() => {
		if (provider) {
			form.reset({
				...defaultValues,
				name: provider.name,
				providerType: provider.config.providerType,
				assignments: provider.assignments ?? [],
				...(provider.config.providerType === "hashicorp" && {
					url: provider.config.url,
					token: provider.config.token,
					namespace: provider.config.namespace ?? "",
					mount: provider.config.mount,
				}),
				...(provider.config.providerType === "infisical" && {
					siteUrl: provider.config.siteUrl,
					clientId: provider.config.clientId,
					clientSecret: provider.config.clientSecret,
					projectId: provider.config.projectId,
					environmentSlug: provider.config.environmentSlug,
					secretPath: provider.config.secretPath,
				}),
				...((provider.config.providerType === "aws" ||
					provider.config.providerType === "aws-parameter-store") && {
					region: provider.config.region,
					accessKeyId: provider.config.accessKeyId,
					secretAccessKey: provider.config.secretAccessKey,
					awsEndpoint: provider.config.endpoint ?? "",
				}),
				...(provider.config.providerType === "aws-parameter-store" && {
					parameterPath: provider.config.parameterPath ?? "",
				}),
				...(provider.config.providerType === "doppler" && {
					serviceToken: provider.config.serviceToken,
					dopplerProject: provider.config.project ?? "",
					dopplerConfig: provider.config.config ?? "",
				}),
				...(provider.config.providerType === "azure" && {
					vaultUri: provider.config.vaultUri,
					tenantId: provider.config.tenantId,
					azureClientId: provider.config.clientId,
					azureClientSecret: provider.config.clientSecret,
				}),
				...(provider.config.providerType === "scaleway" && {
					scalewayRegion: provider.config.region,
					scalewayProjectId: provider.config.projectId,
					scalewaySecretKey: provider.config.secretKey,
					scalewayApiUrl: provider.config.apiUrl,
				}),
				...(provider.config.providerType === "phase" && {
					phaseToken: provider.config.token,
					phaseAppId: provider.config.appId,
					phaseEnv: provider.config.env,
					phasePath: provider.config.path,
					phaseApiUrl: provider.config.apiUrl,
				}),
			});
		} else if (!vaultProviderId) {
			form.reset(defaultValues);
		}
	}, [provider, vaultProviderId, form, isOpen]);

	const onSubmit = form.handleSubmit(async (data) => {
		const payload: any = {
			name: data.name,
			config: buildConfig(data),
			assignments: data.assignments,
			...(vaultProviderId && { vaultProviderId }),
		};
		await mutateAsync(payload)
			.then(() => {
				notify("success", {
					header: vaultProviderId
						? `Updated secrets provider ${data.name}`
						: `Created secrets provider ${data.name}`,
				});
				utils.vaultProvider.all.invalidate();
				setIsOpen(false);
			})
			.catch(() => {});
	});

	const onTestConnection = async () => {
		setTestError(null);
		const isValid = await form.trigger();
		if (!isValid) {
			return;
		}
		const data = form.getValues();
		await testConnection({
			config: buildConfig(data),
			...(vaultProviderId && { vaultProviderId }),
		})
			.then(() => {
				notify("success", { header: "Connected to the secrets provider" });
			})
			.catch((err) => {
				setTestError(extractErrorMessage(err) ?? "Connection failed");
			});
	};

	const allAssigned = assignments.length === orgProjects?.length;
	const showTrigger = children !== undefined || controlledOpen === undefined;
	const { control } = form;

	return (
		<>
			{showTrigger && (
				<Trigger onOpen={() => setIsOpen(true)}>
					{children ??
						(vaultProviderId ? (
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
					vaultProviderId ? "Edit secrets provider" : "Add secrets provider"
				}
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel={vaultProviderId ? "Save changes" : "Add provider"}
						onPrimary={() => void onSubmit()}
						loading={isPending}
						extra={
							<Button
								loading={isTesting}
								onClick={() => void onTestConnection()}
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
							Reference secrets in your environment variables with{" "}
							<Code>{"${{vault.<name>.<secret>}}"}</Code>. Secrets are fetched
							at deploy time and never stored in openhost.
						</Box>
						{error && (
							<Alert type="error" header="Couldn't save the secrets provider">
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
								{testError}
							</Alert>
						)}
						<RhfInput
							control={control}
							name="name"
							label="Name"
							placeholder="prod-vault"
						/>
						<RhfCustom
							control={control}
							name="providerType"
							label="Provider"
							description={
								vaultProviderId
									? "The provider type can't be changed after creation."
									: undefined
							}
							stretch
							render={({ value, onChange }) => (
								<Tiles
									value={value as string}
									onChange={({ detail }) => onChange(detail.value)}
									columns={4}
									items={Object.entries(providerLabels).map(([type, label]) => {
										const ProviderIcon =
											vaultProviderIcons[type as ProviderType];
										return {
											value: type,
											label,
											disabled: !!vaultProviderId,
											image: <ProviderIcon className="size-8" />,
										};
									})}
								/>
							)}
						/>

						{providerType === "hashicorp" && (
							<SpaceBetween size="l">
								<RhfInput
									control={control}
									name="url"
									label="Vault URL"
									placeholder="https://vault.example.com:8200"
								/>
								<RhfInput
									control={control}
									name="token"
									label="Token"
									type="password"
								/>
								<ColumnLayout columns={2}>
									<RhfInput
										control={control}
										name="mount"
										label="KV mount"
										placeholder="secret"
									/>
									<RhfInput
										control={control}
										name="namespace"
										label="Namespace"
										optional
										placeholder="admin"
									/>
								</ColumnLayout>
								<Hint>
									Reference format:{" "}
									<Code>{"${{vault.<name>.path/to/secret:FIELD}}"}</Code>
								</Hint>
							</SpaceBetween>
						)}

						{providerType === "infisical" && (
							<SpaceBetween size="l">
								<RhfInput
									control={control}
									name="siteUrl"
									label="Site URL"
									placeholder="https://app.infisical.com"
								/>
								<ColumnLayout columns={2}>
									<RhfInput
										control={control}
										name="clientId"
										label="Client ID"
									/>
									<RhfInput
										control={control}
										name="clientSecret"
										label="Client secret"
										type="password"
									/>
								</ColumnLayout>
								<ColumnLayout columns={2}>
									<RhfInput
										control={control}
										name="projectId"
										label="Project ID"
									/>
									<RhfInput
										control={control}
										name="environmentSlug"
										label="Environment"
										placeholder="prod"
									/>
								</ColumnLayout>
								<RhfInput
									control={control}
									name="secretPath"
									label="Secret path"
									placeholder="/"
								/>
							</SpaceBetween>
						)}

						{(providerType === "aws" ||
							providerType === "aws-parameter-store") && (
							<SpaceBetween size="l">
								<RhfInput
									control={control}
									name="region"
									label="Region"
									placeholder="us-east-1"
								/>
								<RhfInput
									control={control}
									name="accessKeyId"
									label="Access key ID"
								/>
								<RhfInput
									control={control}
									name="secretAccessKey"
									label="Secret access key"
									type="password"
								/>
								<RhfInput
									control={control}
									name="awsEndpoint"
									label="Endpoint"
									optional
									placeholder="http://localhost:4566"
									description="Custom endpoint for VPC endpoints or API-compatible emulators."
								/>
								{providerType === "aws-parameter-store" && (
									<RhfInput
										control={control}
										name="parameterPath"
										label="Discovery path"
										optional
										placeholder="/production/my-app"
										description="Limits parameter browsing and autocomplete to this hierarchy. IAM permissions remain the security boundary."
									/>
								)}
								{providerType === "aws" ? (
									<Hint>
										Reference format:{" "}
										<Code>{"${{vault.<name>.secret-name}}"}</Code> or{" "}
										<Code>{"${{vault.<name>.secret-name:field}}"}</Code> for
										JSON secrets
									</Hint>
								) : (
									<Hint>
										Reference format:{" "}
										<Code>{"${{vault.<name>./path/to/parameter}}"}</Code>.
										SecureString parameters are decrypted automatically.
										Resolution requires <Code>ssm:GetParameters</Code>.
										Discovery requires <Code>ssm:DescribeParameters</Code>.
										Customer-managed KMS keys also require{" "}
										<Code>kms:Decrypt</Code>.
									</Hint>
								)}
							</SpaceBetween>
						)}

						{providerType === "azure" && (
							<SpaceBetween size="l">
								<RhfInput
									control={control}
									name="vaultUri"
									label="Vault URI"
									placeholder="https://my-vault.vault.azure.net"
								/>
								<RhfInput control={control} name="tenantId" label="Tenant ID" />
								<ColumnLayout columns={2}>
									<RhfInput
										control={control}
										name="azureClientId"
										label="Client ID"
									/>
									<RhfInput
										control={control}
										name="azureClientSecret"
										label="Client secret"
										type="password"
									/>
								</ColumnLayout>
								<Hint>
									App registration with the "Key Vault Secrets User" role on the
									vault. Reference format:{" "}
									<Code>{"${{vault.<name>.secret-name}}"}</Code>
								</Hint>
							</SpaceBetween>
						)}

						{providerType === "doppler" && (
							<SpaceBetween size="l">
								<RhfInput
									control={control}
									name="serviceToken"
									label="Token"
									type="password"
									placeholder="dp.st..."
									description="Service tokens (dp.st.) are recommended: read-only and scoped to a single project and config."
								/>
								<ColumnLayout columns={2}>
									<RhfInput
										control={control}
										name="dopplerProject"
										label="Project"
										optional
										placeholder="my-project"
									/>
									<RhfInput
										control={control}
										name="dopplerConfig"
										label="Config"
										optional
										placeholder="prd"
									/>
								</ColumnLayout>
								<Hint>
									Only needed for personal (dp.pt.) or CLI (dp.ct.) tokens;
									service tokens already carry them.
								</Hint>
							</SpaceBetween>
						)}

						{providerType === "scaleway" && (
							<SpaceBetween size="l">
								<ColumnLayout columns={2}>
									<RhfSelect
										control={control}
										name="scalewayRegion"
										label="Region"
										placeholder="fr-par"
										options={["fr-par", "nl-ams", "pl-waw"].map((region) => ({
											value: region,
											label: region,
										}))}
									/>
									<RhfInput
										control={control}
										name="scalewayProjectId"
										label="Project ID"
										placeholder="00000000-0000-0000-0000-000000000000"
									/>
								</ColumnLayout>
								<RhfInput
									control={control}
									name="scalewaySecretKey"
									label="Secret key"
									type="password"
									description={
										<>
											The secret key of an API key with the{" "}
											<Code>SecretManagerReadOnly</Code> permission set.
										</>
									}
								/>
								<RhfInput
									control={control}
									name="scalewayApiUrl"
									label="API URL"
									placeholder="https://api.scaleway.com"
								/>
								<Hint>
									Reference format:{" "}
									<Code>{"${{vault.<name>.secret-name}}"}</Code>,{" "}
									<Code>{"${{vault.<name>.folder/secret-name}}"}</Code> for
									secrets in a path, or{" "}
									<Code>{"${{vault.<name>.secret-name:field}}"}</Code> for JSON
									secrets
								</Hint>
							</SpaceBetween>
						)}

						{providerType === "phase" && (
							<SpaceBetween size="l">
								<RhfInput
									control={control}
									name="phaseToken"
									label="Service account REST API token"
									type="password"
									description={
										<>
											Use the REST API token from a service account, not the
											CLI/SDK <Code>pss_*</Code> token. Paste the token only,
											without the <Code>ServiceAccount</Code> prefix. The Phase
											app must have server-side encryption (SSE) enabled.
										</>
									}
								/>
								<ColumnLayout columns={2}>
									<RhfInput
										control={control}
										name="phaseAppId"
										label="App ID"
										placeholder="00000000-0000-0000-0000-000000000000"
									/>
									<RhfInput
										control={control}
										name="phaseEnv"
										label="Environment"
										placeholder="Production"
									/>
								</ColumnLayout>
								<RhfInput
									control={control}
									name="phasePath"
									label="Secret path"
									placeholder="/"
								/>
								<RhfInput
									control={control}
									name="phaseApiUrl"
									label="API URL"
									placeholder="https://api.phase.dev"
									description={
										<>
											Self-hosted Phase defaults to{" "}
											<Code>{"${HTTP_PROTOCOL}${HOST}/service/public"}</Code>
										</>
									}
								/>
								<Hint>
									Reference format:{" "}
									<Code>{"${{vault.<name>.SECRET_KEY}}"}</Code>
								</Hint>
							</SpaceBetween>
						)}

						<FormField
							label="Access"
							description="This provider can only be referenced from the selected projects. Pick environments to narrow it further; none selected means all environments of that project."
							errorText={form.formState.errors.assignments?.message}
							secondaryControl={
								<Button
									variant="inline-link"
									formAction="none"
									onClick={() =>
										setAssignments(
											allAssigned
												? []
												: (orgProjects ?? []).map((project) => ({
														projectId: project.projectId,
														environmentIds: [],
													})),
										)
									}
								>
									{allAssigned ? "Clear all" : "Access all"}
								</Button>
							}
							stretch
						>
							<SpaceBetween size="xs">
								{orgProjects?.length === 0 && (
									<Box color="text-body-secondary">No projects yet.</Box>
								)}
								{orgProjects?.map((project) => {
									const assignment = assignments.find(
										(a) => a.projectId === project.projectId,
									);
									return (
										<SpaceBetween key={project.projectId} size="xxs">
											<Checkbox
												checked={!!assignment}
												onChange={() => toggleProject(project.projectId)}
											>
												{project.name}
											</Checkbox>
											{assignment && (
												<div className="pl-6">
													<SpaceBetween
														direction="horizontal"
														size="m"
														alignItems="center"
													>
														{project.environments?.map((environment) => (
															<Checkbox
																key={environment.environmentId}
																checked={assignment.environmentIds.includes(
																	environment.environmentId,
																)}
																onChange={() =>
																	toggleEnvironment(
																		project.projectId,
																		environment.environmentId,
																	)
																}
															>
																{environment.name}
															</Checkbox>
														))}
														{assignment.environmentIds.length === 0 && (
															<Box variant="small" color="text-body-secondary">
																All environments
															</Box>
														)}
													</SpaceBetween>
												</div>
											)}
										</SpaceBetween>
									);
								})}
							</SpaceBetween>
						</FormField>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
