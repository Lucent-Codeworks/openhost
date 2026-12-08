import Alert from "@cloudscape-design/components/alert";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import Textarea from "@cloudscape-design/components/textarea";
import Tiles from "@cloudscape-design/components/tiles";
import Toggle from "@cloudscape-design/components/toggle";
import { type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";

type Provider = RouterOutputs["sso"]["listProviders"]["providers"][number];
type ProviderType = "oidc" | "saml";

const errorMessage = (err: unknown, fallback: string) =>
	err instanceof Error ? err.message : fallback;

const authUrl = (path: string) => `${window.location.origin}/api/auth${path}`;

const providerUrls = (type: ProviderType, providerId: string) =>
	type === "oidc"
		? [
				{
					label: "Redirect URI",
					value: authUrl(`/sso/callback/${providerId}`),
				},
			]
		: [
				{
					label: "ACS URL",
					value: authUrl(`/sso/saml2/sp/acs/${providerId}`),
				},
				{
					label: "SP metadata",
					value: authUrl(
						`/sso/saml2/sp/metadata?providerId=${encodeURIComponent(providerId)}`,
					),
				},
			];

const Copyable = ({ label, value }: { label: string; value: string }) => (
	<CopyToClipboard
		variant="inline"
		textToCopy={value}
		copyButtonAriaLabel={`Copy ${label}`}
		copySuccessText={`${label} copied`}
		copyErrorText={`Couldn't copy the ${label}`}
	/>
);

const optional = (label: ReactNode) => (
	<span>
		{label} <i>- optional</i>
	</span>
);

interface ProviderDialogProps {
	provider: Provider | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

const ProviderDialog = ({
	provider,
	open,
	onOpenChange,
}: ProviderDialogProps) => {
	const utils = api.useUtils();
	const register = api.sso.register.useMutation();
	const update = api.sso.update.useMutation();
	const isEdit = !!provider;
	const [type, setType] = useState<ProviderType>(provider?.type ?? "oidc");
	const [providerId, setProviderId] = useState(provider?.providerId ?? "");
	const [domains, setDomains] = useState(provider?.domains.join(", ") ?? "");
	const [issuer, setIssuer] = useState(provider?.issuer ?? "");
	const [clientId, setClientId] = useState(provider?.oidc?.clientId ?? "");
	const [clientSecret, setClientSecret] = useState("");
	const [discoveryEndpoint, setDiscoveryEndpoint] = useState(
		provider?.oidc?.discoveryEndpoint ?? "",
	);
	const [scopes, setScopes] = useState(
		provider?.oidc?.scopes.join(" ") ?? "openid email profile",
	);
	const [pkce, setPkce] = useState(provider?.oidc?.pkce ?? true);
	const [entryPoint, setEntryPoint] = useState(
		provider?.saml?.entryPoint ?? "",
	);
	const [cert, setCert] = useState("");
	const [idpMetadata, setIdpMetadata] = useState("");
	const [audience, setAudience] = useState(provider?.saml?.audience ?? "");
	const [error, setError] = useState<string | null>(null);
	const isPending = register.isPending || update.isPending;
	const canSubmit = !!providerId.trim() && !!domains.trim() && !!issuer.trim();
	const domainsChanged =
		isEdit &&
		domains
			.split(/[\s,]+/)
			.filter(Boolean)
			.join(",")
			.toLowerCase() !== provider.domains.join(",");

	const handleSubmit = async () => {
		if (!canSubmit) return;
		setError(null);
		const input = {
			providerId: providerId.trim(),
			domains: domains.split(/[\s,]+/).filter(Boolean),
			config:
				type === "oidc"
					? {
							type: "oidc" as const,
							issuer: issuer.trim(),
							discoveryEndpoint: discoveryEndpoint.trim() || undefined,
							clientId: clientId.trim(),
							clientSecret,
							scopes: scopes.split(/\s+/).filter(Boolean),
							pkce,
						}
					: {
							type: "saml" as const,
							issuer: issuer.trim(),
							entryPoint: entryPoint.trim() || undefined,
							cert: cert.trim() || undefined,
							idpMetadata: idpMetadata.trim() || undefined,
							audience: audience.trim() || undefined,
						},
		};
		try {
			if (isEdit) {
				await update.mutateAsync(input);
			} else {
				await register.mutateAsync(input);
			}
			await utils.sso.listProviders.invalidate();
			notify("success", {
				header: isEdit ? "Provider updated" : "Provider added",
			});
			onOpenChange(false);
		} catch (err) {
			setError(errorMessage(err, "Failed to save the provider"));
		}
	};

	const trimmedId = providerId.trim();

	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			size="large"
			header={isEdit ? `Edit ${provider.providerId}` : "Add SSO provider"}
			footer={
				<ModalFooter
					onCancel={() => onOpenChange(false)}
					primaryLabel={isEdit ? "Save changes" : "Add provider"}
					onPrimary={() => void handleSubmit()}
					loading={isPending}
					disabled={!canSubmit}
				/>
			}
		>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void handleSubmit();
				}}
			>
				<SpaceBetween size="l">
					<Box variant="p" color="text-body-secondary">
						Users sign in by entering an email address on one of the provider's
						domains.
					</Box>
					{error && (
						<Alert type="error" header="Couldn't save the provider">
							{error}
						</Alert>
					)}
					{!isEdit && (
						<FormField label="Protocol">
							<Tiles
								value={type}
								onChange={({ detail }) => setType(detail.value as ProviderType)}
								columns={2}
								items={[
									{ value: "oidc", label: "OpenID Connect" },
									{ value: "saml", label: "SAML 2.0" },
								]}
							/>
						</FormField>
					)}
					<FormField
						label="Provider ID"
						constraintText="Lowercase letters, numbers and dashes. It is part of the callback URL and can't be changed later."
					>
						<Input
							value={providerId}
							disabled={isEdit}
							placeholder="okta"
							onChange={({ detail }) =>
								setProviderId(detail.value.toLowerCase())
							}
						/>
					</FormField>
					{trimmedId && (
						<Container
							header={
								<Header variant="h3">
									Configure these in your identity provider
								</Header>
							}
						>
							<KeyValuePairs
								items={providerUrls(type, trimmedId).map((url) => ({
									label: url.label,
									value: <Copyable label={url.label} value={url.value} />,
								}))}
							/>
						</Container>
					)}
					<FormField
						label="Email domains"
						constraintText={
							domainsChanged
								? "Changing domains requires verifying them again."
								: "Comma separated, for example example.com, example.org. Subdomains are included."
						}
					>
						<Input
							value={domains}
							placeholder="example.com"
							onChange={({ detail }) => setDomains(detail.value)}
						/>
					</FormField>
					<FormField
						label={type === "oidc" ? "Issuer URL" : "IdP entity ID"}
						constraintText={
							type === "oidc"
								? "For example https://login.example.com/realms/main"
								: "Must be a URL, as shown in your IdP's metadata."
						}
					>
						<Input
							value={issuer}
							placeholder="https://"
							onChange={({ detail }) => setIssuer(detail.value)}
						/>
					</FormField>
					{type === "oidc" ? (
						<>
							<ColumnLayout columns={2}>
								<FormField label="Client ID">
									<Input
										value={clientId}
										onChange={({ detail }) => setClientId(detail.value)}
									/>
								</FormField>
								<FormField
									label="Client secret"
									constraintText={
										isEdit
											? "Leave empty to keep the current secret."
											: undefined
									}
								>
									<Input
										type="password"
										autoComplete={false}
										value={clientSecret}
										onChange={({ detail }) => setClientSecret(detail.value)}
									/>
								</FormField>
							</ColumnLayout>
							<FormField
								label={optional("Discovery URL")}
								constraintText="Defaults to the issuer URL followed by /.well-known/openid-configuration."
							>
								<Input
									value={discoveryEndpoint}
									placeholder="https://"
									onChange={({ detail }) => setDiscoveryEndpoint(detail.value)}
								/>
							</FormField>
							<FormField label="Scopes">
								<Input
									value={scopes}
									onChange={({ detail }) => setScopes(detail.value)}
								/>
							</FormField>
							<Toggle
								checked={pkce}
								onChange={({ detail }) => setPkce(detail.checked)}
							>
								Use PKCE
							</Toggle>
						</>
					) : (
						<>
							<FormField
								label="IdP metadata XML"
								constraintText={
									isEdit
										? "Leave empty to keep the current metadata."
										: "Paste the metadata, or fill in the SSO URL and certificate below instead."
								}
							>
								<Textarea
									rows={4}
									value={idpMetadata}
									spellcheck={false}
									placeholder="<EntityDescriptor ...>"
									onChange={({ detail }) => setIdpMetadata(detail.value)}
								/>
							</FormField>
							<FormField label="SSO URL">
								<Input
									value={entryPoint}
									placeholder="https://"
									onChange={({ detail }) => setEntryPoint(detail.value)}
								/>
							</FormField>
							<FormField
								label="Signing certificate"
								constraintText={
									isEdit
										? "Leave empty to keep the current certificate."
										: undefined
								}
							>
								<Textarea
									rows={4}
									value={cert}
									spellcheck={false}
									placeholder="-----BEGIN CERTIFICATE-----"
									onChange={({ detail }) => setCert(detail.value)}
								/>
							</FormField>
							<FormField
								label={optional("Audience")}
								constraintText="The SP entity ID your IdP expects."
							>
								<Input
									value={audience}
									onChange={({ detail }) => setAudience(detail.value)}
								/>
							</FormField>
						</>
					)}
				</SpaceBetween>
			</form>
		</Modal>
	);
};

const VerifyDomainDialog = ({
	provider,
	canMarkVerified,
	onOpenChange,
}: {
	provider: Provider | null;
	canMarkVerified: boolean;
	onOpenChange: (open: boolean) => void;
}) => {
	const utils = api.useUtils();
	const request = api.sso.requestDomainVerification.useMutation();
	const verify = api.sso.verifyDomain.useMutation();
	const markVerified = api.sso.markVerified.useMutation();
	const [record, setRecord] = useState<{
		recordName: string;
		recordValue: string;
	} | null>(null);
	const [error, setError] = useState<{
		header: string;
		message: string;
	} | null>(null);

	const done = async (message: string) => {
		await utils.sso.listProviders.invalidate();
		notify("success", { header: message });
		onOpenChange(false);
	};

	const run = async (fn: () => Promise<unknown>, fallback: string) => {
		setError(null);
		try {
			await fn();
		} catch (err) {
			setError({ header: fallback, message: errorMessage(err, fallback) });
		}
	};

	return (
		<Modal
			visible={!!provider}
			onDismiss={() => onOpenChange(false)}
			size="medium"
			header="Verify domain ownership"
			footer={
				<ModalFooter
					onCancel={() => onOpenChange(false)}
					primaryLabel="Verify"
					disabled={!record}
					loading={verify.isPending}
					onPrimary={() =>
						provider &&
						void run(async () => {
							await verify.mutateAsync({ providerId: provider.providerId });
							await done("Domain verified");
						}, "Verification failed")
					}
					extra={
						canMarkVerified && (
							<DialogAction
								title="Mark as verified without DNS?"
								description="Only do this if you control these domains and they can't be checked through public DNS, for example internal domains. Anyone signing in through this provider with an email on these domains can access the matching account."
								confirmLabel="Mark verified"
								onClick={() =>
									provider &&
									run(async () => {
										await markVerified.mutateAsync({
											providerId: provider.providerId,
										});
										await done("Domain marked as verified");
									}, "Could not mark the domain as verified")
								}
							>
								<Button>Mark verified manually</Button>
							</DialogAction>
						)
					}
				/>
			}
		>
			<SpaceBetween size="l">
				<Box variant="p">
					Prove you control <b>{provider?.domains.join(", ")}</b> by adding a
					DNS TXT record. Until then nobody can sign in with this provider.
				</Box>
				{error && (
					<Alert type="error" header={error.header}>
						{error.message}
					</Alert>
				)}
				{record && provider ? (
					<SpaceBetween size="s">
						<KeyValuePairs
							items={[
								...provider.domains.map((domain) => ({
									label: `TXT record name for ${domain}`,
									value: (
										<Copyable
											label="record name"
											value={`${record.recordName}.${domain}`}
										/>
									),
								})),
								{
									label: "TXT record value",
									value: (
										<Copyable label="record value" value={record.recordValue} />
									),
								},
							]}
						/>
						<Box variant="small" color="text-body-secondary">
							DNS changes can take a few minutes to propagate.
						</Box>
					</SpaceBetween>
				) : (
					<Button
						loading={request.isPending}
						onClick={() =>
							provider &&
							void run(async () => {
								setRecord(
									await request.mutateAsync({
										providerId: provider.providerId,
									}),
								);
							}, "Could not create the verification record")
						}
					>
						Show DNS record
					</Button>
				)}
			</SpaceBetween>
		</Modal>
	);
};

export const SSOSettings = () => {
	const utils = api.useUtils();
	const { data, isPending } = api.sso.listProviders.useQuery();
	const remove = api.sso.deleteProvider.useMutation();
	const [editing, setEditing] = useState<Provider | null>(null);
	const [dialogOpen, setDialogOpen] = useState(false);
	// Remount per open so the form starts from the selected provider.
	const [dialogKey, setDialogKey] = useState(0);
	const [verifying, setVerifying] = useState<Provider | null>(null);
	const [deleting, setDeleting] = useState<Provider | null>(null);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const providers = data?.providers ?? [];
	const selected = providers.find((p) => p.providerId === selectedId) ?? null;

	const openDialog = (provider: Provider | null) => {
		setEditing(provider);
		setDialogKey((key) => key + 1);
		setDialogOpen(true);
	};

	const handleDelete = async (providerId: string) => {
		try {
			await remove.mutateAsync({ providerId });
			await utils.sso.listProviders.invalidate();
			notify("success", { header: "Provider deleted" });
		} catch (err) {
			notify("error", {
				header: "Couldn't delete the provider",
				content: errorMessage(err, "Failed to delete the provider"),
			});
		}
	};

	return (
		<>
			<Table<Provider>
				variant="container"
				items={providers}
				loading={isPending}
				loadingText="Loading providers"
				trackBy="providerId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.providerId ?? null)
				}
				ariaLabels={{
					selectionGroupLabel: "Provider selection",
					itemSelectionLabel: (_, p) => `Select ${p.providerId}`,
				}}
				header={
					<Header
						variant="h2"
						counter={data ? `(${providers.length})` : undefined}
						description="Let your team sign in through your identity provider with OpenID Connect or SAML. New users are added to this organization with its default role."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<ButtonDropdown
									disabled={!selected}
									items={[
										{
											id: "verify",
											text: "Verify domain",
											disabled: !!selected?.domainVerified,
										},
										{ id: "edit", text: "Edit" },
										{ id: "delete", text: "Delete" },
									]}
									onItemClick={({ detail }) => {
										if (!selected) return;
										if (detail.id === "verify") setVerifying(selected);
										if (detail.id === "edit") openDialog(selected);
										if (detail.id === "delete") setDeleting(selected);
									}}
								>
									Actions
								</ButtonDropdown>
								<Button variant="primary" onClick={() => openDialog(null)}>
									Add provider
								</Button>
							</SpaceBetween>
						}
					>
						Single sign-on
					</Header>
				}
				columnDefinitions={[
					{
						id: "providerId",
						header: "Provider ID",
						isRowHeader: true,
						cell: (p) => <Box fontWeight="bold">{p.providerId}</Box>,
					},
					{
						id: "type",
						header: "Protocol",
						cell: (p) => (
							<Badge color="grey">{p.type === "oidc" ? "OIDC" : "SAML"}</Badge>
						),
					},
					{
						id: "status",
						header: "Domain status",
						cell: (p) =>
							p.domainVerified ? (
								<StatusIndicator type="success">Verified</StatusIndicator>
							) : (
								<StatusIndicator type="warning">
									Domain not verified
								</StatusIndicator>
							),
					},
					{
						id: "domains",
						header: "Domains",
						cell: (p) => p.domains.join(", "),
					},
					{
						id: "issuer",
						header: "Issuer",
						maxWidth: 360,
						cell: (p) => p.issuer,
					},
				]}
				empty={
					<Box textAlign="center" color="inherit">
						<SpaceBetween size="m">
							<b>No SSO providers</b>
							<Box variant="p" color="inherit">
								Add an OpenID Connect or SAML provider to let your team sign in
								with it.
							</Box>
							<Button onClick={() => openDialog(null)}>Add provider</Button>
						</SpaceBetween>
					</Box>
				}
			/>
			<ProviderDialog
				key={dialogKey}
				provider={editing}
				open={dialogOpen}
				onOpenChange={setDialogOpen}
			/>
			<VerifyDomainDialog
				key={verifying?.providerId ?? "none"}
				provider={verifying}
				canMarkVerified={!!data?.canMarkVerified}
				onOpenChange={(open) => !open && setVerifying(null)}
			/>
			<DialogAction
				open={!!deleting}
				onOpenChange={(open) => !open && setDeleting(null)}
				title={`Delete ${deleting?.providerId ?? ""}?`}
				description="Users who signed in through this provider will need another way to sign in. Their accounts are kept."
				confirmLabel="Delete"
				disabled={remove.isPending}
				onClick={() => deleting && handleDelete(deleting.providerId)}
			/>
		</>
	);
};
