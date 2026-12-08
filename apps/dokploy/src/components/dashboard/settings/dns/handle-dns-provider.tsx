import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tiles from "@cloudscape-design/components/tiles";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { dnsProviderIcons } from "~/components/icons/dns-provider-icons";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfCustom, RhfInput, RhfSelect } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const providerLabels = {
	cloudflare: "Cloudflare",
	route53: "AWS Route53",
	porkbun: "Porkbun",
	infomaniak: "Infomaniak",
	ovh: "OVHcloud",
} as const;

const ovhEndpointLabels = {
	"ovh-eu": "OVHcloud Europe",
	"ovh-ca": "OVHcloud Canada",
	"ovh-us": "OVHcloud US",
	"kimsufi-eu": "Kimsufi Europe",
	"kimsufi-ca": "Kimsufi Canada",
	"soyoustart-eu": "So you Start Europe",
	"soyoustart-ca": "So you Start Canada",
} as const;

type ProviderType = keyof typeof providerLabels;

const DnsProviderSchema = z.object({
	name: z
		.string()
		.min(1, { message: "Name is required" })
		.regex(/^[a-zA-Z0-9_-]+$/, {
			message: "Only letters, numbers, dashes and underscores",
		}),
	providerType: z.enum([
		"cloudflare",
		"route53",
		"porkbun",
		"infomaniak",
		"ovh",
	]),
	apiToken: z.string(),
	accessKeyId: z.string(),
	secretAccessKey: z.string(),
	apiKey: z.string(),
	secretApiKey: z.string(),
	endpoint: z.enum(
		Object.keys(ovhEndpointLabels) as [
			keyof typeof ovhEndpointLabels,
			...(keyof typeof ovhEndpointLabels)[],
		],
	),
	applicationKey: z.string(),
	applicationSecret: z.string(),
	consumerKey: z.string(),
	zone: z.string(),
});

type DnsProviderForm = z.infer<typeof DnsProviderSchema>;

const defaultValues: DnsProviderForm = {
	name: "",
	providerType: "cloudflare",
	apiToken: "",
	accessKeyId: "",
	secretAccessKey: "",
	apiKey: "",
	secretApiKey: "",
	endpoint: "ovh-eu",
	applicationKey: "",
	applicationSecret: "",
	consumerKey: "",
	zone: "",
};

const buildConfig = (data: DnsProviderForm) => {
	switch (data.providerType) {
		case "cloudflare":
			return {
				providerType: "cloudflare" as const,
				apiToken: data.apiToken,
			};
		case "route53":
			return {
				providerType: "route53" as const,
				accessKeyId: data.accessKeyId,
				secretAccessKey: data.secretAccessKey,
			};
		case "porkbun":
			return {
				providerType: "porkbun" as const,
				apiKey: data.apiKey,
				secretApiKey: data.secretApiKey,
			};
		case "infomaniak":
			return {
				providerType: "infomaniak" as const,
				apiToken: data.apiToken,
			};
		case "ovh":
			return {
				providerType: "ovh" as const,
				endpoint: data.endpoint,
				applicationKey: data.applicationKey,
				applicationSecret: data.applicationSecret,
				consumerKey: data.consumerKey,
				zone: data.zone.trim() || undefined,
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

interface Props {
	dnsProviderId?: string;
	/** Replaces the default trigger button. */
	children?: ReactNode;
	/** Controlled mode; without children no trigger is rendered. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

type TestResult = { ok: true } | { ok: false; message?: string };

export const HandleDnsProvider = ({
	dnsProviderId,
	children,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [testResult, setTestResult] = useState<TestResult | null>(null);

	const { data: provider } = api.dnsProvider.one.useQuery(
		{ dnsProviderId: dnsProviderId || "" },
		{ enabled: !!dnsProviderId && isOpen },
	);

	const { mutateAsync, isPending, error, isError, reset } = dnsProviderId
		? api.dnsProvider.update.useMutation()
		: api.dnsProvider.create.useMutation();

	const { mutateAsync: testConnection, isPending: isTesting } =
		api.dnsProvider.testConnection.useMutation();

	const form = useForm<DnsProviderForm>({
		defaultValues,
		resolver: zodResolver(DnsProviderSchema),
	});

	const providerType = form.watch("providerType");

	useEffect(() => {
		if (isOpen) {
			setTestResult(null);
			reset();
		}
	}, [isOpen, reset]);

	useEffect(() => {
		if (provider) {
			form.reset({
				...defaultValues,
				name: provider.name,
				providerType: provider.config.providerType,
				...(provider.config.providerType === "cloudflare" && {
					apiToken: provider.config.apiToken,
				}),
				...(provider.config.providerType === "route53" && {
					accessKeyId: provider.config.accessKeyId,
					secretAccessKey: provider.config.secretAccessKey,
				}),
				...(provider.config.providerType === "porkbun" && {
					apiKey: provider.config.apiKey,
					secretApiKey: provider.config.secretApiKey,
				}),
				...(provider.config.providerType === "infomaniak" && {
					apiToken: provider.config.apiToken,
				}),
				...(provider.config.providerType === "ovh" && {
					endpoint: provider.config.endpoint,
					applicationKey: provider.config.applicationKey,
					applicationSecret: provider.config.applicationSecret,
					consumerKey: provider.config.consumerKey,
					zone: provider.config.zone ?? "",
				}),
			});
		} else if (!dnsProviderId) {
			form.reset(defaultValues);
		}
	}, [provider, dnsProviderId, form, isOpen]);

	const onSubmit = form.handleSubmit(async (data) => {
		const payload: any = {
			name: data.name,
			config: buildConfig(data),
			...(dnsProviderId && { dnsProviderId }),
		};
		await mutateAsync(payload)
			.then(() => {
				notify("success", {
					header: dnsProviderId
						? `Updated DNS provider ${data.name}`
						: `Added DNS provider ${data.name}`,
				});
				utils.dnsProvider.all.invalidate();
				setIsOpen(false);
			})
			.catch(() => {});
	});

	const onTestConnection = async () => {
		setTestResult(null);
		const isValid = await form.trigger();
		if (!isValid) {
			return;
		}
		const data = form.getValues();
		await testConnection({
			config: buildConfig(data),
			...(dnsProviderId && { dnsProviderId }),
		})
			.then(() => setTestResult({ ok: true }))
			.catch((err) =>
				setTestResult({ ok: false, message: extractErrorMessage(err) }),
			);
	};

	const showTrigger = open === undefined || children !== undefined;

	return (
		<>
			{showTrigger && (
				<Trigger onOpen={() => setIsOpen(true)}>
					{children ??
						(dnsProviderId ? (
							<Button
								variant="icon"
								iconName="edit"
								ariaLabel="Edit provider"
							/>
						) : (
							<Button variant="primary">Add provider</Button>
						))}
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				size="medium"
				header={dnsProviderId ? "Edit DNS provider" : "Add DNS provider"}
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel={dnsProviderId ? "Save changes" : "Add provider"}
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
							Connect a DNS provider to create records for your domains
							automatically instead of setting them up by hand.
						</Box>
						{isError && (
							<Alert type="error" header="Couldn't save the DNS provider">
								{error?.message}
							</Alert>
						)}
						{testResult &&
							(testResult.ok ? (
								<Alert
									type="success"
									dismissible
									onDismiss={() => setTestResult(null)}
								>
									Connection successful.
								</Alert>
							) : (
								<Alert
									type="error"
									header="Connection failed"
									dismissible
									onDismiss={() => setTestResult(null)}
								>
									{testResult.message}
								</Alert>
							))}
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							constraintText="Letters, numbers, dashes and underscores."
							placeholder="prod-cloudflare"
						/>
						<RhfCustom
							control={form.control}
							name="providerType"
							label="Provider"
							description={
								dnsProviderId
									? "The provider type can't be changed after creation."
									: undefined
							}
							render={({ value, onChange }) => (
								<Tiles
									value={value}
									onChange={({ detail }) => onChange(detail.value)}
									columns={3}
									items={Object.entries(providerLabels).map(
										([type, label]) => {
											const ProviderIcon =
												dnsProviderIcons[type as ProviderType];
											return {
												value: type,
												label,
												disabled: !!dnsProviderId,
												image: <ProviderIcon className="size-8" />,
											};
										},
									)}
								/>
							)}
						/>

						{providerType === "cloudflare" && (
							<RhfInput
								control={form.control}
								name="apiToken"
								label="API token"
								type="password"
								constraintText="Create a token scoped to Zone → DNS → Edit for the zones you want to manage. Avoid the Global API Key."
							/>
						)}

						{providerType === "route53" && (
							<>
								<RhfInput
									control={form.control}
									name="accessKeyId"
									label="Access key ID"
								/>
								<RhfInput
									control={form.control}
									name="secretAccessKey"
									label="Secret access key"
									type="password"
									constraintText={
										<>
											Use an IAM user or role scoped to{" "}
											<code>route53:ListHostedZones</code>,{" "}
											<code>route53:ListResourceRecordSets</code> and{" "}
											<code>route53:ChangeResourceRecordSets</code>. Avoid root
											account credentials.
										</>
									}
								/>
							</>
						)}

						{providerType === "porkbun" && (
							<>
								<RhfInput control={form.control} name="apiKey" label="API key" />
								<RhfInput
									control={form.control}
									name="secretApiKey"
									label="Secret API key"
									type="password"
									constraintText="Create API keys at porkbun.com/account/api and make sure API access is enabled for the domains you want to manage."
								/>
							</>
						)}

						{providerType === "infomaniak" && (
							<RhfInput
								control={form.control}
								name="apiToken"
								label="API token"
								type="password"
								constraintText={
									<>
										Create a token at manager.infomaniak.com with the{" "}
										<code>domain:read</code>, <code>dns:read</code> and{" "}
										<code>dns:write</code> scopes.
									</>
								}
							/>
						)}

						{providerType === "ovh" && (
							<>
								<RhfSelect
									control={form.control}
									name="endpoint"
									label="API endpoint"
									placeholder="Choose an endpoint"
									options={Object.entries(ovhEndpointLabels).map(
										([value, label]) => ({ value, label }),
									)}
								/>
								<RhfInput
									control={form.control}
									name="applicationKey"
									label="Application key"
								/>
								<RhfInput
									control={form.control}
									name="applicationSecret"
									label="Application secret"
									type="password"
								/>
								<RhfInput
									control={form.control}
									name="consumerKey"
									label="Consumer key"
									type="password"
									constraintText={
										<>
											Create the three keys at once on api.ovh.com/createToken,
											with exactly these five rights:
											<br />
											<code>GET /domain/zone</code>
											<br />
											<code>GET /domain/zone/*</code>
											<br />
											<code>POST /domain/zone/*</code>
											<br />
											<code>PUT /domain/zone/*</code>
											<br />
											<code>DELETE /domain/zone/*</code>
											<br />
											The first one lists your zones and has to be granted on
											its own: OVH matches rights per exact path, so{" "}
											<code>/domain/zone/*</code> does not cover it.
										</>
									}
								/>
								<RhfInput
									control={form.control}
									name="zone"
									label="Zone"
									optional
									placeholder="example.com"
									constraintText={
										<>
											Restrict this provider to a single DNS zone: only records
											in it are listed and changed. Leave empty to use every
											zone the credentials can access. When set, the{" "}
											<code>GET /domain/zone</code> right is not needed. This is
											enforced here only, so also limit the OVH token to that
											zone if you need a hard guarantee.
										</>
									}
								/>
							</>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
