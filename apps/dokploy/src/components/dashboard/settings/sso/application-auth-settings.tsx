import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import Toggle from "@cloudscape-design/components/toggle";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";

type Target = RouterOutputs["forwardAuth"]["listGates"][number];
type CertificateType = "none" | "letsencrypt" | "custom";

const errorMessage = (err: unknown, fallback: string) =>
	err instanceof Error ? err.message : fallback;

const CERTIFICATE_OPTIONS: { value: CertificateType; label: string }[] = [
	{ value: "letsencrypt", label: "Let's Encrypt" },
	{ value: "none", label: "None" },
	{ value: "custom", label: "Custom resolver" },
];

const targetKey = (target: Target) => target.serverId ?? "dokploy";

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
	const [error, setError] = useState<string | null>(null);
	const oidcProviders = (sso?.providers ?? []).filter((p) => p.type === "oidc");
	const providerOptions = oidcProviders.map((p) => ({
		value: p.providerId,
		label: p.providerId,
		description: p.issuer,
	}));
	const domain = authDomain.trim().toLowerCase();
	const callbackUrl = domain
		? `${https ? "https" : "http"}://${domain}/oauth2/callback`
		: "";
	const canSave = !!providerId && !!domain;

	const handleSave = async () => {
		if (!target || !canSave) return;
		setError(null);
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
			notify("success", { header: "Application authentication deployed" });
			onOpenChange(false);
		} catch (err) {
			setError(errorMessage(err, "Could not deploy the authentication proxy"));
		}
	};

	return (
		<Modal
			visible={!!target}
			onDismiss={() => onOpenChange(false)}
			size="medium"
			header={`Application authentication on ${target?.name ?? ""}`}
			footer={
				<ModalFooter
					onCancel={() => onOpenChange(false)}
					primaryLabel={gate ? "Save and redeploy" : "Deploy"}
					onPrimary={() => void handleSave()}
					loading={configure.isPending}
					disabled={!canSave}
				/>
			}
		>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void handleSave();
				}}
			>
				<SpaceBetween size="l">
					<Box variant="p" color="text-body-secondary">
						Deploys an authentication proxy (oauth2-proxy) on this server.
						Protected domains send visitors to your identity provider before
						they reach the application.
					</Box>
					{error && (
						<Alert type="error" header="Couldn't deploy the proxy">
							{error}
						</Alert>
					)}
					<FormField
						label="Identity provider"
						constraintText={
							sso && oidcProviders.length === 0
								? "Add an OpenID Connect provider under Single sign-on first."
								: undefined
						}
					>
						<Select
							selectedOption={
								providerOptions.find((o) => o.value === providerId) ?? null
							}
							onChange={({ detail }) =>
								setProviderId(detail.selectedOption.value ?? "")
							}
							options={providerOptions}
							placeholder="Choose an OpenID Connect provider"
							empty="No OpenID Connect providers"
						/>
					</FormField>
					<FormField
						label="Auth domain"
						constraintText="Point its DNS at this server. Only domains under the same base domain (for example app.example.com) can be protected."
					>
						<Input
							value={authDomain}
							placeholder="auth.example.com"
							onChange={({ detail }) => setAuthDomain(detail.value)}
						/>
					</FormField>
					<Toggle
						checked={https}
						onChange={({ detail }) => setHttps(detail.checked)}
					>
						HTTPS
					</Toggle>
					{https && (
						<FormField label="Certificate">
							<SpaceBetween size="xs">
								<Select
									selectedOption={
										CERTIFICATE_OPTIONS.find(
											(o) => o.value === certificateType,
										) ?? null
									}
									onChange={({ detail }) =>
										setCertificateType(
											detail.selectedOption.value as CertificateType,
										)
									}
									options={CERTIFICATE_OPTIONS}
								/>
								{certificateType === "custom" && (
									<Input
										ariaLabel="Certificate resolver"
										value={customCertResolver}
										placeholder="Resolver name"
										onChange={({ detail }) =>
											setCustomCertResolver(detail.value)
										}
									/>
								)}
							</SpaceBetween>
						</FormField>
					)}
					{callbackUrl && (
						<Alert type="info" header="Add this redirect URI to your provider">
							<SpaceBetween size="xs">
								<Box variant="p">
									Register it on the provider's client in your identity
									provider.
								</Box>
								<CopyToClipboard
									variant="inline"
									textToCopy={callbackUrl}
									copyButtonAriaLabel="Copy redirect URI"
									copySuccessText="Redirect URI copied"
									copyErrorText="Couldn't copy the redirect URI"
								/>
							</SpaceBetween>
						</Alert>
					)}
				</SpaceBetween>
			</form>
		</Modal>
	);
};

const GateStatus = ({ target }: { target: Target }) => {
	if (!target.gate) {
		return <StatusIndicator type="stopped">Not set up</StatusIndicator>;
	}
	return (
		<SpaceBetween direction="horizontal" size="xs">
			{target.gate.running ? (
				<StatusIndicator type="success">Running</StatusIndicator>
			) : (
				<StatusIndicator type="error">Not running</StatusIndicator>
			)}
			{!target.gate.providerId && (
				<StatusIndicator type="warning">Provider deleted</StatusIndicator>
			)}
		</SpaceBetween>
	);
};

export const ApplicationAuthSettings = () => {
	const utils = api.useUtils();
	const { data: targets, isPending } = api.forwardAuth.listGates.useQuery();
	const remove = api.forwardAuth.removeGate.useMutation();
	const [editing, setEditing] = useState<Target | null>(null);
	const [selectedKey, setSelectedKey] = useState<string | null>(null);
	const [removing, setRemoving] = useState<Target | null>(null);
	const selected =
		targets?.find((target) => targetKey(target) === selectedKey) ?? null;

	const handleRemove = async (target: Target) => {
		try {
			await remove.mutateAsync({ serverId: target.serverId });
			await utils.forwardAuth.listGates.invalidate();
			notify("success", { header: "Authentication proxy removed" });
		} catch (err) {
			notify("error", {
				header: "Couldn't remove the proxy",
				content: errorMessage(err, "Could not remove the proxy"),
			});
		}
	};

	return (
		<>
			<Table
				variant="container"
				items={targets ?? []}
				loading={isPending}
				loadingText="Loading servers"
				trackBy={targetKey}
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedKey(
						detail.selectedItems[0] ? targetKey(detail.selectedItems[0]) : null,
					)
				}
				ariaLabels={{
					selectionGroupLabel: "Server selection",
					itemSelectionLabel: (_, target) => `Select ${target.name}`,
				}}
				header={
					<Header
						variant="h2"
						counter={targets ? `(${targets.length})` : undefined}
						description="Put deployed applications behind your identity provider. Set up the authentication proxy per server here, then turn on SSO for individual domains from each application's Domains tab."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<ButtonDropdown
									disabled={!selected?.gate}
									items={[
										{
											id: "remove",
											text: "Remove authentication",
											disabledReason:
												selected?.gate && selected.gate.protectedDomains > 0
													? "Turn off SSO on the protected domains first."
													: undefined,
											disabled:
												!!selected?.gate && selected.gate.protectedDomains > 0,
										},
									]}
									onItemClick={({ detail }) => {
										if (detail.id === "remove" && selected) {
											setRemoving(selected);
										}
									}}
								>
									Actions
								</ButtonDropdown>
								<Button
									variant="primary"
									disabled={!selected}
									onClick={() => selected && setEditing(selected)}
								>
									{selected?.gate ? "Configure" : "Set up"}
								</Button>
							</SpaceBetween>
						}
					>
						Application authentication
					</Header>
				}
				columnDefinitions={[
					{
						id: "name",
						header: "Server",
						isRowHeader: true,
						cell: (target) => <Box fontWeight="bold">{target.name}</Box>,
					},
					{
						id: "status",
						header: "Status",
						cell: (target) => <GateStatus target={target} />,
					},
					{
						id: "authDomain",
						header: "Auth domain",
						cell: (target) => target.gate?.authDomain || "-",
					},
					{
						id: "provider",
						header: "Provider",
						cell: (target) => target.gate?.providerId || "-",
					},
					{
						id: "protected",
						header: "Protected domains",
						cell: (target) =>
							target.gate ? target.gate.protectedDomains : "-",
					},
				]}
				empty={
					<Box textAlign="center" color="inherit">
						<SpaceBetween size="m">
							<b>No servers</b>
							<Box variant="p" color="inherit">
								No servers you can manage. Remote servers appear here, and the
								openhost server is managed by the instance owner.
							</Box>
						</SpaceBetween>
					</Box>
				}
			/>
			<GateDialog
				key={editing ? targetKey(editing) : "none"}
				target={editing}
				onOpenChange={(open) => !open && setEditing(null)}
			/>
			<DialogAction
				open={!!removing}
				onOpenChange={(open) => !open && setRemoving(null)}
				title={`Remove authentication from ${removing?.name ?? ""}?`}
				description="The authentication proxy and its auth domain are removed."
				confirmLabel="Remove"
				disabled={remove.isPending}
				onClick={() => removing && handleRemove(removing)}
			/>
		</>
	);
};
