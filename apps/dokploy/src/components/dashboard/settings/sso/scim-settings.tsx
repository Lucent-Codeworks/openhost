import { Copy, Loader2, RefreshCw, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AlertBlock } from "~/components/shared/alert-block";
import { DialogAction } from "~/components/shared/dialog-action";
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
import { api } from "~/utils/api";

const copy = (value: string) => {
	navigator.clipboard.writeText(value);
	toast.success("Copied");
};

const CopyField = ({ label, value }: { label: string; value: string }) => (
	<div className="space-y-1">
		<div className="text-xs font-medium text-muted-foreground">{label}</div>
		<div className="flex items-center gap-2">
			<code className="flex-1 break-all rounded-md border bg-muted px-2 py-1.5 text-xs">
				{value}
			</code>
			<Button
				type="button"
				variant="ghost"
				size="icon"
				aria-label={`Copy ${label}`}
				onClick={() => copy(value)}
			>
				<Copy className="size-4" />
			</Button>
		</div>
	</div>
);

export const ScimSettings = () => {
	const utils = api.useUtils();
	const { data: connections, isPending } = api.scim.listProviders.useQuery();
	const generate = api.scim.generateToken.useMutation();
	const revoke = api.scim.revoke.useMutation();
	const [name, setName] = useState("");
	const [token, setToken] = useState<{
		providerId: string;
		value: string;
	} | null>(null);
	const endpoint =
		typeof window === "undefined"
			? ""
			: `${window.location.origin}/api/auth/scim/v2`;

	const handleGenerate = async (providerId: string) => {
		try {
			const { scimToken } = await generate.mutateAsync({ providerId });
			await utils.scim.listProviders.invalidate();
			setName("");
			setToken({ providerId, value: scimToken });
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not generate a token",
			);
		}
	};

	const handleRevoke = async (providerId: string) => {
		try {
			await revoke.mutateAsync({ providerId });
			await utils.scim.listProviders.invalidate();
			toast.success("Token revoked");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not revoke");
		}
	};

	return (
		<>
			<CardHeader>
				<CardTitle className="text-xl flex flex-row gap-2">
					<Users className="size-6 text-muted-foreground self-center" />
					SCIM Provisioning
				</CardTitle>
				<CardDescription>
					Let your identity provider create, update and deactivate users in this
					organization automatically. Only emails on this organization's
					verified SSO domains can be provisioned, and provisioned users sign in
					with SSO.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-6 px-3 sm:px-6 py-8 border-t">
				<CopyField label="SCIM base URL" value={endpoint} />
				<form
					className="flex flex-wrap items-end gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						handleGenerate(name.trim());
					}}
				>
					<div className="flex-1 min-w-48 space-y-2">
						<Label htmlFor="scim-name">New connection</Label>
						<Input
							id="scim-name"
							value={name}
							placeholder="okta-scim"
							onChange={(e) => setName(e.target.value.toLowerCase())}
						/>
					</div>
					<Button
						type="submit"
						isLoading={generate.isPending}
						disabled={!name.trim()}
					>
						Generate token
					</Button>
				</form>
				{isPending ? (
					<div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
						<span>Loading...</span>
						<Loader2 className="size-4 animate-spin" />
					</div>
				) : connections && connections.length > 0 ? (
					<div className="divide-y rounded-md border">
						{connections.map((connection) => (
							<div
								key={connection.providerId}
								className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
							>
								<div className="flex flex-col gap-1">
									<span className="font-medium">{connection.providerId}</span>
									<span className="text-xs text-muted-foreground">
										{connection.provisionedUsers} provisioned user
										{connection.provisionedUsers === 1 ? "" : "s"}
									</span>
								</div>
								<div className="flex items-center gap-1">
									<DialogAction
										title={`Replace the token for ${connection.providerId}?`}
										description="The current token stops working immediately. Update your identity provider with the new one."
										type="default"
										onClick={() => handleGenerate(connection.providerId)}
									>
										<Button
											variant="ghost"
											size="icon"
											aria-label={`Replace token for ${connection.providerId}`}
										>
											<RefreshCw className="size-4" />
										</Button>
									</DialogAction>
									<DialogAction
										title={`Revoke ${connection.providerId}?`}
										description="Your identity provider can no longer sync users. Provisioned users keep their accounts and access."
										onClick={() => handleRevoke(connection.providerId)}
									>
										<Button
											variant="ghost"
											size="icon"
											aria-label={`Revoke ${connection.providerId}`}
										>
											<Trash2 className="size-4 text-destructive" />
										</Button>
									</DialogAction>
								</div>
							</div>
						))}
					</div>
				) : (
					<p className="text-sm text-muted-foreground">
						No SCIM connections yet.
					</p>
				)}
			</CardContent>
			<Dialog open={!!token} onOpenChange={(open) => !open && setToken(null)}>
				<DialogContent className="sm:max-w-xl">
					<DialogHeader>
						<DialogTitle>SCIM token for {token?.providerId}</DialogTitle>
						<DialogDescription>
							Paste this into your identity provider as the bearer token.
						</DialogDescription>
					</DialogHeader>
					<AlertBlock type="warning">
						This token is shown only once. It is stored hashed and cannot be
						displayed again.
					</AlertBlock>
					{token && (
						<div className="space-y-3">
							<CopyField label="SCIM base URL" value={endpoint} />
							<CopyField label="Bearer token" value={token.value} />
						</div>
					)}
					<DialogFooter>
						<Button onClick={() => setToken(null)}>Done</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
};
