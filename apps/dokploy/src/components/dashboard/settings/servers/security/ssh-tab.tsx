import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Toggle from "@cloudscape-design/components/toggle";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { AlertBlock } from "~/components/shared/alert-block";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { ErrorState, LoadingState, SectionHeader } from "./section-header";

type PermitRootLogin = "yes" | "prohibit-password" | "no";

interface Props {
	serverId: string;
	canEdit: boolean;
}

export const SshTab = ({ serverId, canEdit }: Props) => {
	const { data, isPending, isError, error, refetch, isRefetching } =
		api.serverSecurity.sshSecurity.useQuery({ serverId }, { retry: false });
	const updateSettings = api.serverSecurity.updateSshSettings.useMutation();
	const removeKey = api.serverSecurity.removeAuthorizedKey.useMutation();

	const [passwordAuthentication, setPasswordAuthentication] = useState(false);
	const [permitRootLogin, setPermitRootLogin] =
		useState<PermitRootLogin>("prohibit-password");
	const [maxAuthTries, setMaxAuthTries] = useState(3);
	const [applyOpen, setApplyOpen] = useState(false);
	const [removeOpen, setRemoveOpen] = useState(false);
	const [selectedFingerprint, setSelectedFingerprint] = useState<string | null>(
		null,
	);

	useEffect(() => {
		if (!data) return;
		setPasswordAuthentication(data.settings?.passwordAuthentication);
		setPermitRootLogin(data.settings?.permitRootLogin);
		setMaxAuthTries(data.settings?.maxAuthTries);
	}, [data]);

	if (isPending) return <LoadingState label="Reading SSH configuration..." />;
	if (isError)
		return (
			<ErrorState
				message={error.message}
				onRetry={() => refetch()}
				isRetrying={isRefetching}
			/>
		);

	const connectsAsRoot = data.username === "root";
	const isDirty =
		passwordAuthentication !== data.settings?.passwordAuthentication ||
		permitRootLogin !== data.settings?.permitRootLogin ||
		maxAuthTries !== data.settings?.maxAuthTries;
	const maxAuthTriesValid = maxAuthTries >= 1 && maxAuthTries <= 10;

	const rootOptions = [
		{ value: "prohibit-password", label: "Key only" },
		{ value: "yes", label: "Allowed" },
		{ value: "no", label: "Disabled", disabled: connectsAsRoot },
	];

	const keys = data.authorizedKeys ?? [];
	const selectedKey =
		keys.find((k) => k.fingerprint === selectedFingerprint) ?? null;

	const apply = async () => {
		try {
			await updateSettings.mutateAsync({
				serverId,
				passwordAuthentication,
				permitRootLogin,
				maxAuthTries,
			});
			notify("success", { header: "SSH settings applied" });
			await refetch();
		} catch (err) {
			notify("error", {
				header: "Couldn't apply SSH settings",
				content: (err as Error).message,
			});
		}
	};

	const remove = async () => {
		if (!selectedKey) return;
		try {
			await removeKey.mutateAsync({
				serverId,
				fingerprint: selectedKey.fingerprint,
			});
			notify("success", { header: "Key removed" });
			setSelectedFingerprint(null);
			await refetch();
		} catch (err) {
			notify("error", {
				header: "Couldn't remove the key",
				content: (err as Error).message,
			});
		}
	};

	return (
		<SpaceBetween size="l">
			<SectionHeader
				title="SSH"
				description={`SSH daemon settings (port ${data.port}) and the keys allowed to log in as ${data.username}.`}
				onRefresh={() => refetch()}
				isRefreshing={isRefetching}
			/>

			{data.settings?.passwordAuthentication && (
				<AlertBlock type="warning">
					Password authentication is enabled, which makes the server a target
					for brute force attacks. openhost connects with an SSH key, so it is
					safe to disable it if you also log in with a key.
				</AlertBlock>
			)}

			<Form
				actions={
					<Button
						variant="primary"
						disabled={!canEdit || !isDirty || !maxAuthTriesValid}
						loading={updateSettings.isPending}
						onClick={() => setApplyOpen(true)}
					>
						Apply settings
					</Button>
				}
			>
				<Container header={<Header variant="h3">Daemon settings</Header>}>
					<SpaceBetween size="l">
						<FormField
							label="Password authentication"
							description="Allow logging in with a password instead of a key."
						>
							<Toggle
								checked={passwordAuthentication}
								disabled={!canEdit}
								onChange={({ detail }) =>
									setPasswordAuthentication(detail.checked)
								}
							>
								{passwordAuthentication ? "Enabled" : "Disabled"}
							</Toggle>
						</FormField>
						<FormField
							label="Root login"
							description={
								connectsAsRoot
									? "openhost connects as root, so root login can't be fully disabled."
									: "Whether root can log in over SSH."
							}
						>
							<Select
								disabled={!canEdit}
								selectedOption={
									rootOptions.find((o) => o.value === permitRootLogin) ?? null
								}
								onChange={({ detail }) =>
									setPermitRootLogin(
										detail.selectedOption.value as PermitRootLogin,
									)
								}
								options={rootOptions}
							/>
						</FormField>
						<FormField
							label="Max auth tries"
							description="Authentication attempts allowed per connection."
							constraintText="Between 1 and 10."
							errorText={
								maxAuthTriesValid ? undefined : "Enter a number from 1 to 10."
							}
						>
							<Input
								type="number"
								disabled={!canEdit}
								value={String(maxAuthTries)}
								onChange={({ detail }) => setMaxAuthTries(Number(detail.value))}
							/>
						</FormField>
					</SpaceBetween>
				</Container>
			</Form>

			<Table
				variant="container"
				items={keys}
				trackBy={(k) => `${k.line}-${k.fingerprint}`}
				selectionType="single"
				selectedItems={selectedKey ? [selectedKey] : []}
				isItemDisabled={(k) => k.usedByDokploy}
				onSelectionChange={({ detail }) =>
					setSelectedFingerprint(detail.selectedItems[0]?.fingerprint ?? null)
				}
				header={
					<Header
						counter={`(${keys.length})`}
						description="Keys used by openhost can't be removed."
						actions={
							<Button
								disabled={!canEdit || !selectedKey}
								loading={removeKey.isPending}
								onClick={() => setRemoveOpen(true)}
							>
								Remove
							</Button>
						}
					>
						Authorized keys for {data.username}
					</Header>
				}
				empty={
					<Box textAlign="center" color="inherit" padding="s">
						No authorized keys found
					</Box>
				}
				columnDefinitions={[
					{
						id: "type",
						header: "Type",
						cell: (k) => (
							<>
								{k.type} <Box variant="small">{k.bits}</Box>
							</>
						),
					},
					{
						id: "fingerprint",
						header: "Fingerprint",
						cell: (k) => <Box variant="code">{k.fingerprint}</Box>,
					},
					{
						id: "comment",
						header: "Comment",
						cell: (k) => (
							<SpaceBetween direction="horizontal" size="xs">
								<span>{k.comment || "-"}</span>
								{k.usedByDokploy && <Badge color="blue">openhost</Badge>}
							</SpaceBetween>
						),
					},
				]}
			/>

			<DialogAction
				open={applyOpen}
				onOpenChange={setApplyOpen}
				title="Apply SSH settings"
				confirmLabel="Apply"
				description="The SSH daemon reloads with the new settings and existing sessions stay open. openhost then reconnects to verify it still has access; if it can't, the server restores the previous settings within 60 seconds."
				onClick={apply}
			/>
			<DialogAction
				open={removeOpen}
				onOpenChange={setRemoveOpen}
				title="Remove authorized key"
				confirmLabel="Remove"
				description={
					selectedKey
						? `Anyone using the key ${selectedKey.fingerprint} will no longer be able to log in as ${data.username}.`
						: ""
				}
				onClick={remove}
			/>
		</SpaceBetween>
	);
};
