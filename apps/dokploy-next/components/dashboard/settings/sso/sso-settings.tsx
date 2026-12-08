import {
	BadgeCheck,
	Copy,
	KeyRound,
	Loader2,
	Pencil,
	Plus,
	ShieldAlert,
	Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DialogAction } from "@/components/shared/dialog-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { api, type RouterOutputs } from "@/utils/api";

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

const CopyField = ({ label, value }: { label: string; value: string }) => (
	<div className="space-y-1">
		<div className="text-xs font-medium text-muted-foreground">{label}</div>
		<div className="flex items-center gap-2">
			<code className="flex-1 truncate rounded-md border bg-muted px-2 py-1.5 text-xs">
				{value}
			</code>
			<Button
				type="button"
				variant="ghost"
				size="icon"
				aria-label={`Copy ${label}`}
				onClick={() => {
					navigator.clipboard.writeText(value);
					toast.success("Copied");
				}}
			>
				<Copy className="size-4" />
			</Button>
		</div>
	</div>
);

const Field = ({
	id,
	label,
	hint,
	children,
}: {
	id: string;
	label: string;
	hint?: string;
	children: React.ReactNode;
}) => (
	<div className="space-y-2">
		<Label htmlFor={id}>{label}</Label>
		{children}
		{hint && <p className="text-xs text-muted-foreground">{hint}</p>}
	</div>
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
	const isPending = register.isPending || update.isPending;
	const domainsChanged =
		isEdit &&
		domains
			.split(/[\s,]+/)
			.filter(Boolean)
			.join(",")
			.toLowerCase() !== provider.domains.join(",");

	const handleSubmit = async () => {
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
			toast.success(isEdit ? "Provider updated" : "Provider added");
			onOpenChange(false);
		} catch (err) {
			toast.error(errorMessage(err, "Failed to save the provider"));
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>
						{isEdit ? `Edit ${provider.providerId}` : "Add SSO provider"}
					</DialogTitle>
					<DialogDescription>
						Users sign in by entering an email address on one of the provider's
						domains.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-4">
					{!isEdit && (
						<Tabs
							value={type}
							onValueChange={(value) => setType(value as ProviderType)}
						>
							<TabsList className="grid w-full grid-cols-2">
								<TabsTrigger value="oidc">OpenID Connect</TabsTrigger>
								<TabsTrigger value="saml">SAML 2.0</TabsTrigger>
							</TabsList>
						</Tabs>
					)}
					<Field
						id="sso-provider-id"
						label="Provider ID"
						hint="Lowercase letters, numbers and dashes. It is part of the callback URL and cannot be changed later."
					>
						<Input
							id="sso-provider-id"
							value={providerId}
							disabled={isEdit}
							placeholder="okta"
							onChange={(e) => setProviderId(e.target.value.toLowerCase())}
						/>
					</Field>
					{providerId.trim() && (
						<div className="space-y-2 rounded-md border p-3">
							<div className="text-sm font-medium">
								Configure these in your identity provider
							</div>
							{providerUrls(type, providerId.trim()).map((url) => (
								<CopyField key={url.label} {...url} />
							))}
						</div>
					)}
					<Field
						id="sso-domains"
						label="Email domains"
						hint={
							domainsChanged
								? "Changing domains requires verifying them again."
								: "Comma separated, for example example.com, example.org. Subdomains are included."
						}
					>
						<Input
							id="sso-domains"
							value={domains}
							placeholder="example.com"
							onChange={(e) => setDomains(e.target.value)}
						/>
					</Field>
					<Field
						id="sso-issuer"
						label={type === "oidc" ? "Issuer URL" : "IdP entity ID"}
						hint={
							type === "oidc"
								? "For example https://login.example.com/realms/main"
								: "Must be a URL, as shown in your IdP's metadata."
						}
					>
						<Input
							id="sso-issuer"
							value={issuer}
							placeholder="https://"
							onChange={(e) => setIssuer(e.target.value)}
						/>
					</Field>
					{type === "oidc" ? (
						<>
							<div className="grid gap-4 sm:grid-cols-2">
								<Field id="sso-client-id" label="Client ID">
									<Input
										id="sso-client-id"
										value={clientId}
										onChange={(e) => setClientId(e.target.value)}
									/>
								</Field>
								<Field
									id="sso-client-secret"
									label="Client secret"
									hint={
										isEdit
											? "Leave empty to keep the current secret."
											: undefined
									}
								>
									<Input
										id="sso-client-secret"
										type="password"
										autoComplete="off"
										value={clientSecret}
										onChange={(e) => setClientSecret(e.target.value)}
									/>
								</Field>
							</div>
							<Field
								id="sso-discovery"
								label="Discovery URL"
								hint="Optional. Defaults to the issuer URL followed by /.well-known/openid-configuration."
							>
								<Input
									id="sso-discovery"
									value={discoveryEndpoint}
									placeholder="https://"
									onChange={(e) => setDiscoveryEndpoint(e.target.value)}
								/>
							</Field>
							<Field id="sso-scopes" label="Scopes">
								<Input
									id="sso-scopes"
									value={scopes}
									onChange={(e) => setScopes(e.target.value)}
								/>
							</Field>
							<div className="flex items-center justify-between rounded-md border px-3 py-2">
								<Label htmlFor="sso-pkce">Use PKCE</Label>
								<Switch
									id="sso-pkce"
									checked={pkce}
									onCheckedChange={setPkce}
								/>
							</div>
						</>
					) : (
						<>
							<Field
								id="sso-idp-metadata"
								label="IdP metadata XML"
								hint={
									isEdit
										? "Leave empty to keep the current metadata."
										: "Paste the metadata, or fill in the SSO URL and certificate below instead."
								}
							>
								<Textarea
									id="sso-idp-metadata"
									rows={4}
									value={idpMetadata}
									className="font-mono text-xs"
									placeholder="<EntityDescriptor ...>"
									onChange={(e) => setIdpMetadata(e.target.value)}
								/>
							</Field>
							<Field id="sso-entry-point" label="SSO URL">
								<Input
									id="sso-entry-point"
									value={entryPoint}
									placeholder="https://"
									onChange={(e) => setEntryPoint(e.target.value)}
								/>
							</Field>
							<Field
								id="sso-cert"
								label="Signing certificate"
								hint={
									isEdit
										? "Leave empty to keep the current certificate."
										: undefined
								}
							>
								<Textarea
									id="sso-cert"
									rows={4}
									value={cert}
									className="font-mono text-xs"
									placeholder="-----BEGIN CERTIFICATE-----"
									onChange={(e) => setCert(e.target.value)}
								/>
							</Field>
							<Field
								id="sso-audience"
								label="Audience"
								hint="Optional. The SP entity ID your IdP expects."
							>
								<Input
									id="sso-audience"
									value={audience}
									onChange={(e) => setAudience(e.target.value)}
								/>
							</Field>
						</>
					)}
				</div>
				<DialogFooter>
					<Button variant="outline" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button
						onClick={handleSubmit}
						isLoading={isPending}
						disabled={!providerId.trim() || !domains.trim() || !issuer.trim()}
					>
						{isEdit ? "Save changes" : "Add provider"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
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

	const done = async (message: string) => {
		await utils.sso.listProviders.invalidate();
		toast.success(message);
		onOpenChange(false);
	};

	const run = async (fn: () => Promise<unknown>, fallback: string) => {
		try {
			await fn();
		} catch (err) {
			toast.error(errorMessage(err, fallback));
		}
	};

	return (
		<Dialog open={!!provider} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>Verify domain ownership</DialogTitle>
					<DialogDescription>
						Prove you control{" "}
						<span className="font-medium">{provider?.domains.join(", ")}</span>{" "}
						by adding a DNS TXT record. Until then nobody can sign in with this
						provider.
					</DialogDescription>
				</DialogHeader>
				{record && provider ? (
					<div className="space-y-3">
						{provider.domains.map((domain) => (
							<CopyField
								key={domain}
								label={`TXT record name for ${domain}`}
								value={`${record.recordName}.${domain}`}
							/>
						))}
						<CopyField label="TXT record value" value={record.recordValue} />
						<p className="text-xs text-muted-foreground">
							DNS changes can take a few minutes to propagate.
						</p>
					</div>
				) : (
					<Button
						variant="outline"
						isLoading={request.isPending}
						onClick={() =>
							provider &&
							run(async () => {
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
				<DialogFooter className="flex-col gap-2 sm:flex-row">
					{canMarkVerified && (
						<DialogAction
							title="Mark as verified without DNS?"
							description="Only do this if you control these domains and they cannot be checked through public DNS, for example internal domains. Anyone signing in through this provider with an email on these domains can access the matching account."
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
							<Button variant="ghost">Mark verified manually</Button>
						</DialogAction>
					)}
					<Button
						disabled={!record}
						isLoading={verify.isPending}
						onClick={() =>
							provider &&
							run(async () => {
								await verify.mutateAsync({ providerId: provider.providerId });
								await done("Domain verified");
							}, "Verification failed")
						}
					>
						Verify
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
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
	const providers = data?.providers ?? [];

	const openDialog = (provider: Provider | null) => {
		setEditing(provider);
		setDialogKey((key) => key + 1);
		setDialogOpen(true);
	};

	const handleDelete = async (providerId: string) => {
		try {
			await remove.mutateAsync({ providerId });
			await utils.sso.listProviders.invalidate();
			toast.success("Provider deleted");
		} catch (err) {
			toast.error(errorMessage(err, "Failed to delete the provider"));
		}
	};

	return (
		<>
			<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
				<div className="space-y-1.5">
					<CardTitle className="text-xl flex flex-row gap-2">
						<KeyRound className="size-6 text-muted-foreground self-center" />
						Single Sign-On
					</CardTitle>
					<CardDescription>
						Let your team sign in through your identity provider with OpenID
						Connect or SAML. New users are added to this organization with its
						default role.
					</CardDescription>
				</div>
				<Button onClick={() => openDialog(null)}>
					<Plus className="size-4" />
					Add provider
				</Button>
			</CardHeader>
			<CardContent className="px-3 sm:px-6 py-8 border-t">
				{isPending ? (
					<div className="flex items-center justify-center gap-2 text-sm text-muted-foreground min-h-[10vh]">
						<span>Loading...</span>
						<Loader2 className="size-4 animate-spin" />
					</div>
				) : providers.length === 0 ? (
					<div className="flex flex-col items-center justify-center gap-2 min-h-[10vh] text-sm text-muted-foreground">
						<KeyRound className="size-8" />
						No SSO providers yet.
					</div>
				) : (
					<div className="divide-y rounded-md border">
						{providers.map((provider) => (
							<div
								key={provider.providerId}
								className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
							>
								<div className="flex min-w-0 flex-col gap-1">
									<div className="flex flex-wrap items-center gap-2">
										<span className="font-medium">{provider.providerId}</span>
										<Badge variant="outline">
											{provider.type === "oidc" ? "OIDC" : "SAML"}
										</Badge>
										{provider.domainVerified ? (
											<Badge variant="secondary">
												<BadgeCheck className="size-3" />
												Verified
											</Badge>
										) : (
											<Badge variant="destructive">
												<ShieldAlert className="size-3" />
												Domain not verified
											</Badge>
										)}
									</div>
									<span className="truncate text-xs text-muted-foreground">
										{provider.domains.join(", ")} · {provider.issuer}
									</span>
								</div>
								<div className="flex items-center gap-1">
									{!provider.domainVerified && (
										<Button
											variant="outline"
											size="sm"
											onClick={() => setVerifying(provider)}
										>
											Verify domain
										</Button>
									)}
									<Button
										variant="ghost"
										size="icon"
										aria-label={`Edit ${provider.providerId}`}
										onClick={() => openDialog(provider)}
									>
										<Pencil className="size-4" />
									</Button>
									<DialogAction
										title={`Delete ${provider.providerId}?`}
										description="Users who signed in through this provider will need another way to sign in. Their accounts are kept."
										disabled={remove.isPending}
										onClick={() => handleDelete(provider.providerId)}
									>
										<Button
											variant="ghost"
											size="icon"
											aria-label={`Delete ${provider.providerId}`}
										>
											<Trash2 className="size-4 text-destructive" />
										</Button>
									</DialogAction>
								</div>
							</div>
						))}
					</div>
				)}
			</CardContent>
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
		</>
	);
};
