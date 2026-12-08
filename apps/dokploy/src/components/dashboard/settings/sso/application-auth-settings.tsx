import { Copy, Loader2, Server, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AlertBlock } from "~/components/shared/alert-block";
import { DialogAction } from "~/components/shared/dialog-action";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { api, type RouterOutputs } from "~/utils/api";

type Target = RouterOutputs["forwardAuth"]["listGates"][number];
type CertificateType = "none" | "letsencrypt" | "custom";

const errorMessage = (err: unknown, fallback: string) =>
	err instanceof Error ? err.message : fallback;

const GateDialog = ({
	target,
	onOpenChange,
}: {
	target: Target | null;
	onOpenChange: (open: boolean) => void;
}) => {
	const utils = api.useUtils();
	const { data: sso } = api.sso.listProviders.useQuery(undefined, {
		enabled: !!target,
	});
	const configure = api.forwardAuth.configureGate.useMutation();
	const gate = target?.gate;
	const [providerId, setProviderId] = useState(gate?.providerId ?? "");
	const [authDomain, setAuthDomain] = useState(gate?.authDomain ?? "");
	const [https, setHttps] = useState(gate?.https ?? true);
	const [certificateType, setCertificateType] = useState<CertificateType>(
		gate?.certificateType ?? "letsencrypt",
	);
	const [customCertResolver, setCustomCertResolver] = useState(
		gate?.customCertResolver ?? "",
	);
	const oidcProviders = (sso?.providers ?? []).filter((p) => p.type === "oidc");
	const domain = authDomain.trim().toLowerCase();
	const callbackUrl = domain
		? `${https ? "https" : "http"}://${domain}/oauth2/callback`
		: "";

	const handleSave = async () => {
		if (!target) return;
		try {
			await configure.mutateAsync({
				serverId: target.serverId,
				providerId,
				authDomain: domain,
				https,
				certificateType: https ? certificateType : "none",
				customCertResolver:
					certificateType === "custom" ? customCertResolver.trim() : undefined,
			});
			await utils.forwardAuth.listGates.invalidate();
			toast.success("Application authentication deployed");
			onOpenChange(false);
		} catch (err) {
			toast.error(
				errorMessage(err, "Could not deploy the authentication proxy"),
			);
		}
	};

	return (
		<Dialog open={!!target} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>
						Application authentication on {target?.name}
					</DialogTitle>
					<DialogDescription>
						Deploys an authentication proxy (oauth2-proxy) on this server.
						Protected domains send visitors to your identity provider before
						they reach the application.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-4">
					<div className="space-y-2">
						<Label htmlFor="gate-provider">Identity provider</Label>
						<Select value={providerId} onValueChange={setProviderId}>
							<SelectTrigger id="gate-provider">
								<SelectValue placeholder="Select an OpenID Connect provider" />
							</SelectTrigger>
							<SelectContent>
								{oidcProviders.map((p) => (
									<SelectItem key={p.providerId} value={p.providerId}>
										{p.providerId} ({p.issuer})
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{sso && oidcProviders.length === 0 && (
							<p className="text-xs text-muted-foreground">
								Add an OpenID Connect provider under Single Sign-On first.
							</p>
						)}
					</div>
					<div className="space-y-2">
						<Label htmlFor="gate-domain">Auth domain</Label>
						<Input
							id="gate-domain"
							value={authDomain}
							placeholder="auth.example.com"
							onChange={(e) => setAuthDomain(e.target.value)}
						/>
						<p className="text-xs text-muted-foreground">
							Point its DNS at this server. Only domains under the same base
							domain (for example app.example.com) can be protected.
						</p>
					</div>
					<div className="flex items-center justify-between rounded-md border px-3 py-2">
						<Label htmlFor="gate-https">HTTPS</Label>
						<Switch
							id="gate-https"
							checked={https}
							onCheckedChange={setHttps}
						/>
					</div>
					{https && (
						<div className="space-y-2">
							<Label htmlFor="gate-cert">Certificate</Label>
							<Select
								value={certificateType}
								onValueChange={(v) => setCertificateType(v as CertificateType)}
							>
								<SelectTrigger id="gate-cert">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="letsencrypt">Let's Encrypt</SelectItem>
									<SelectItem value="none">None</SelectItem>
									<SelectItem value="custom">Custom resolver</SelectItem>
								</SelectContent>
							</Select>
							{certificateType === "custom" && (
								<Input
									aria-label="Certificate resolver"
									value={customCertResolver}
									placeholder="Resolver name"
									onChange={(e) => setCustomCertResolver(e.target.value)}
								/>
							)}
						</div>
					)}
					{callbackUrl && (
						<AlertBlock type="info">
							<div className="space-y-2">
								<span>
									Add this redirect URI to the provider's client in your
									identity provider:
								</span>
								<div className="flex items-center gap-2">
									<code className="flex-1 break-all rounded-md border bg-muted px-2 py-1 text-xs">
										{callbackUrl}
									</code>
									<Button
										type="button"
										variant="ghost"
										size="icon"
										aria-label="Copy redirect URI"
										onClick={() => {
											navigator.clipboard.writeText(callbackUrl);
											toast.success("Copied");
										}}
									>
										<Copy className="size-4" />
									</Button>
								</div>
							</div>
						</AlertBlock>
					)}
				</div>
				<DialogFooter>
					<Button variant="outline" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button
						onClick={handleSave}
						isLoading={configure.isPending}
						disabled={!providerId || !domain}
					>
						{gate ? "Save and redeploy" : "Deploy"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};

export const ApplicationAuthSettings = () => {
	const utils = api.useUtils();
	const { data: targets, isPending } = api.forwardAuth.listGates.useQuery();
	const remove = api.forwardAuth.removeGate.useMutation();
	const [editing, setEditing] = useState<Target | null>(null);

	const handleRemove = async (target: Target) => {
		try {
			await remove.mutateAsync({ serverId: target.serverId });
			await utils.forwardAuth.listGates.invalidate();
			toast.success("Authentication proxy removed");
		} catch (err) {
			toast.error(errorMessage(err, "Could not remove the proxy"));
		}
	};

	return (
		<>
			<CardHeader>
				<CardTitle className="text-xl flex flex-row gap-2">
					<ShieldCheck className="size-6 text-muted-foreground self-center" />
					Application Authentication
				</CardTitle>
				<CardDescription>
					Put deployed applications behind your identity provider. Set up the
					authentication proxy per server here, then turn on SSO for individual
					domains from each application's Domains tab.
				</CardDescription>
			</CardHeader>
			<CardContent className="px-3 sm:px-6 py-8 border-t">
				{isPending ? (
					<div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
						<span>Loading...</span>
						<Loader2 className="size-4 animate-spin" />
					</div>
				) : !targets?.length ? (
					<p className="text-sm text-muted-foreground">
						No servers you can manage. Remote servers appear here, and the
						Dokploy server is managed by the instance owner.
					</p>
				) : (
					<div className="divide-y rounded-md border">
						{targets.map((target) => (
							<div
								key={target.serverId ?? "dokploy"}
								className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
							>
								<div className="flex min-w-0 flex-col gap-1">
									<div className="flex flex-wrap items-center gap-2">
										<Server className="size-4 text-muted-foreground" />
										<span className="font-medium">{target.name}</span>
										{!target.gate ? (
											<Badge variant="outline">Not set up</Badge>
										) : target.gate.running ? (
											<Badge variant="secondary">Running</Badge>
										) : (
											<Badge variant="destructive">Not running</Badge>
										)}
										{target.gate && !target.gate.providerId && (
											<Badge variant="destructive">Provider deleted</Badge>
										)}
									</div>
									{target.gate && (
										<span className="truncate text-xs text-muted-foreground">
											{target.gate.authDomain} · {target.gate.providerId} ·{" "}
											{target.gate.protectedDomains} protected domain
											{target.gate.protectedDomains === 1 ? "" : "s"}
										</span>
									)}
								</div>
								<div className="flex items-center gap-1">
									<Button
										variant="outline"
										size="sm"
										onClick={() => setEditing(target)}
									>
										{target.gate ? "Configure" : "Set up"}
									</Button>
									{target.gate && (
										<DialogAction
											title={`Remove authentication from ${target.name}?`}
											description={
												target.gate.protectedDomains > 0
													? "Turn off SSO on the protected domains first."
													: "The authentication proxy and its auth domain are removed."
											}
											disabled={
												remove.isPending || target.gate.protectedDomains > 0
											}
											onClick={() => handleRemove(target)}
										>
											<Button
												variant="ghost"
												size="icon"
												aria-label={`Remove authentication from ${target.name}`}
											>
												<Trash2 className="size-4 text-destructive" />
											</Button>
										</DialogAction>
									)}
								</div>
							</div>
						))}
					</div>
				)}
			</CardContent>
			<GateDialog
				key={editing ? (editing.serverId ?? "dokploy") : "none"}
				target={editing}
				onOpenChange={(open) => !open && setEditing(null)}
			/>
		</>
	);
};
