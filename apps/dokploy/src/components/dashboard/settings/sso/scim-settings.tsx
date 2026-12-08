import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";

type Connection = RouterOutputs["scim"]["listProviders"][number];

const Copyable = ({ label, value }: { label: string; value: string }) => (
	<CopyToClipboard
		variant="inline"
		textToCopy={value}
		copyButtonAriaLabel={`Copy ${label}`}
		copySuccessText={`${label} copied`}
		copyErrorText={`Couldn't copy the ${label.toLowerCase()}`}
	/>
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
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [confirm, setConfirm] = useState<{
		kind: "replace" | "revoke";
		providerId: string;
	} | null>(null);
	const selected =
		connections?.find((c) => c.providerId === selectedId) ?? null;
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
			notify("error", {
				header: "Couldn't generate a token",
				content: err instanceof Error ? err.message : undefined,
			});
		}
	};

	const handleRevoke = async (providerId: string) => {
		try {
			await revoke.mutateAsync({ providerId });
			await utils.scim.listProviders.invalidate();
			notify("success", { header: "Token revoked" });
		} catch (err) {
			notify("error", {
				header: "Couldn't revoke the token",
				content: err instanceof Error ? err.message : undefined,
			});
		}
	};

	return (
		<>
			<Container
				header={
					<Header
						variant="h2"
						description="Let your identity provider create, update and deactivate users in this organization automatically. Only emails on this organization's verified SSO domains can be provisioned, and provisioned users sign in with SSO."
					>
						SCIM provisioning
					</Header>
				}
			>
				<SpaceBetween size="l">
					<KeyValuePairs
						items={[
							{
								label: "SCIM base URL",
								value: <Copyable label="SCIM base URL" value={endpoint} />,
							},
						]}
					/>
					<form
						onSubmit={(event) => {
							event.preventDefault();
							if (name.trim()) void handleGenerate(name.trim());
						}}
					>
						<FormField
							label="New connection"
							description="Generates a bearer token for a new identity provider connection."
							secondaryControl={
								<Button
									formAction="submit"
									loading={generate.isPending}
									disabled={!name.trim()}
								>
									Generate token
								</Button>
							}
						>
							<Input
								value={name}
								placeholder="okta-scim"
								onChange={({ detail }) => setName(detail.value.toLowerCase())}
							/>
						</FormField>
					</form>
					<Table<Connection>
						variant="borderless"
						items={connections ?? []}
						loading={isPending}
						loadingText="Loading connections"
						trackBy="providerId"
						selectionType="single"
						selectedItems={selected ? [selected] : []}
						onSelectionChange={({ detail }) =>
							setSelectedId(detail.selectedItems[0]?.providerId ?? null)
						}
						ariaLabels={{
							selectionGroupLabel: "Connection selection",
							itemSelectionLabel: (_, c) => `Select ${c.providerId}`,
						}}
						header={
							<Header
								variant="h3"
								counter={connections ? `(${connections.length})` : undefined}
								actions={
									<ButtonDropdown
										disabled={!selected}
										items={[
											{ id: "replace", text: "Replace token" },
											{ id: "revoke", text: "Revoke" },
										]}
										onItemClick={({ detail }) => {
											if (!selected) return;
											setConfirm({
												kind: detail.id as "replace" | "revoke",
												providerId: selected.providerId,
											});
										}}
									>
										Actions
									</ButtonDropdown>
								}
							>
								Connections
							</Header>
						}
						columnDefinitions={[
							{
								id: "name",
								header: "Connection",
								isRowHeader: true,
								cell: (c) => c.providerId,
							},
							{
								id: "users",
								header: "Provisioned users",
								cell: (c) => c.provisionedUsers,
							},
						]}
						empty={
							<Box textAlign="center" color="inherit">
								<b>No SCIM connections</b>
								<Box variant="p" color="inherit">
									Generate a token to connect an identity provider.
								</Box>
							</Box>
						}
					/>
				</SpaceBetween>
			</Container>
			<DialogAction
				open={confirm?.kind === "replace"}
				onOpenChange={(open) => !open && setConfirm(null)}
				title={`Replace the token for ${confirm?.providerId ?? ""}?`}
				description="The current token stops working immediately. Update your identity provider with the new one."
				confirmLabel="Replace token"
				onClick={() => confirm && handleGenerate(confirm.providerId)}
			/>
			<DialogAction
				open={confirm?.kind === "revoke"}
				onOpenChange={(open) => !open && setConfirm(null)}
				title={`Revoke ${confirm?.providerId ?? ""}?`}
				description="Your identity provider can no longer sync users. Provisioned users keep their accounts and access."
				confirmLabel="Revoke"
				onClick={() => confirm && handleRevoke(confirm.providerId)}
			/>
			<Modal
				visible={!!token}
				onDismiss={() => setToken(null)}
				size="medium"
				header={`SCIM token for ${token?.providerId ?? ""}`}
				footer={
					<Box float="right">
						<Button variant="primary" onClick={() => setToken(null)}>
							Done
						</Button>
					</Box>
				}
			>
				<SpaceBetween size="l">
					<Box variant="p">
						Paste this into your identity provider as the bearer token.
					</Box>
					<Alert type="warning">
						This token is shown only once. It is stored hashed and can't be
						displayed again.
					</Alert>
					{token && (
						<KeyValuePairs
							items={[
								{
									label: "SCIM base URL",
									value: <Copyable label="SCIM base URL" value={endpoint} />,
								},
								{
									label: "Bearer token",
									value: <Copyable label="Bearer token" value={token.value} />,
								},
							]}
						/>
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};
