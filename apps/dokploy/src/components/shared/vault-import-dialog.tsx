import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useMemo, useState } from "react";
import { StatusIndicator } from "~/components/console/status-indicator";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";

interface Props {
	projectId?: string;
	environmentId?: string;
	currentEnv: string;
	onImport: (nextEnv: string) => void;
}

const normalizeSecretName = (secretName: string) => {
	const normalized = secretName
		.replace(/[^a-zA-Z0-9]+/g, "_")
		.replace(/^_+|_+$/g, "")
		.toUpperCase();
	return /^[0-9]/.test(normalized) ? `_${normalized}` : normalized || "SECRET";
};

const parseEnvKeys = (env: string) => {
	const keys = new Set<string>();
	for (const line of env.split("\n")) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
		keys.add(trimmed.slice(0, trimmed.indexOf("=")).trim());
	}
	return keys;
};

const setEnvValue = (env: string, key: string, ref: string) => {
	const lines = env.split("\n");
	const line = `${key}=${ref}`;
	const index = lines.findIndex((l) => {
		const trimmed = l.trim();
		return (
			trimmed &&
			!trimmed.startsWith("#") &&
			trimmed.includes("=") &&
			trimmed.slice(0, trimmed.indexOf("=")).trim() === key
		);
	});
	if (index >= 0) {
		lines[index] = line;
		return lines.join("\n");
	}
	const withTrailingNewline = env.length > 0 && !env.endsWith("\n") ? "\n" : "";
	return `${env}${withTrailingNewline}${line}\n`;
};

export const VaultImportDialog = ({
	projectId,
	environmentId,
	currentEnv,
	onImport,
}: Props) => {
	const [isOpen, setIsOpen] = useState(false);
	const [vaultProviderId, setVaultProviderId] = useState<string | undefined>();
	const [selected, setSelected] = useState<string[]>([]);
	const [keyOverrides, setKeyOverrides] = useState<Record<string, string>>({});

	const { data: allProviders } = api.vaultProvider.all.useQuery();
	const providers = useMemo(
		() =>
			(allProviders ?? []).filter((provider) =>
				provider.assignments?.some(
					(assignment) =>
						assignment.projectId === projectId &&
						(assignment.environmentIds.length === 0 ||
							!environmentId ||
							assignment.environmentIds.includes(environmentId)),
				),
			),
		[allProviders, projectId, environmentId],
	);

	const activeProviderId = vaultProviderId ?? providers[0]?.vaultProviderId;
	const activeProvider = providers.find(
		(p) => p.vaultProviderId === activeProviderId,
	);
	const providerOptions = providers.map((p) => ({
		value: p.vaultProviderId,
		label: p.name,
		description: p.providerType,
	}));

	const { data: secretNames, isLoading } =
		api.vaultProvider.listSecretNames.useQuery(
			{
				vaultProviderId: activeProviderId ?? "",
				projectId: projectId ?? "",
				environmentId,
			},
			{ enabled: isOpen && !!activeProviderId && !!projectId },
		);

	const existingKeys = useMemo(() => parseEnvKeys(currentEnv), [currentEnv]);

	const rows = useMemo(
		() =>
			(secretNames ?? []).map((secretName) => {
				const key = keyOverrides[secretName] ?? normalizeSecretName(secretName);
				return { secretName, key, conflict: existingKeys.has(key) };
			}),
		[secretNames, keyOverrides, existingKeys],
	);

	const close = () => {
		setIsOpen(false);
		setVaultProviderId(undefined);
		setSelected([]);
		setKeyOverrides({});
	};

	const handleImport = () => {
		if (!activeProvider) return;
		let next = currentEnv;
		for (const row of rows) {
			if (!selected.includes(row.secretName)) continue;
			next = setEnvValue(
				next,
				row.key,
				`\${{vault.${activeProvider.name}.${row.secretName}}}`,
			);
		}
		onImport(next);
		close();
	};

	if (!projectId || providers.length === 0) {
		return null;
	}

	return (
		<>
			<Button
				iconName="download"
				formAction="none"
				onClick={() => setIsOpen(true)}
			>
				Import from vault
			</Button>
			<Modal
				visible={isOpen}
				onDismiss={close}
				size="large"
				header={
					<Header description="Each selected secret is added as a vault reference. Secrets already defined are skipped unless you select them.">
						Import secrets from vault
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={close}
						primaryLabel={`Import ${selected.length || ""} ${selected.length === 1 ? "secret" : "secrets"}`}
						onPrimary={handleImport}
						disabled={selected.length === 0}
					/>
				}
			>
				<SpaceBetween size="l">
					<FormField label="Vault provider">
						<Select
							selectedOption={
								providerOptions.find((o) => o.value === activeProviderId) ??
								null
							}
							onChange={({ detail }) => {
								setVaultProviderId(detail.selectedOption.value);
								setSelected([]);
								setKeyOverrides({});
							}}
							options={providerOptions}
						/>
					</FormField>
					<Table
						variant="embedded"
						items={rows}
						trackBy="secretName"
						loading={isLoading}
						loadingText="Loading secrets"
						selectionType="multi"
						selectedItems={rows.filter((r) => selected.includes(r.secretName))}
						onSelectionChange={({ detail }) =>
							setSelected(detail.selectedItems.map((r) => r.secretName))
						}
						header={
							<Header
								counter={
									rows.length
										? `(${selected.length}/${rows.length})`
										: undefined
								}
							>
								Secrets
							</Header>
						}
						columnDefinitions={[
							{
								id: "secret",
								header: "Secret",
								cell: (r) => <Box variant="code">{r.secretName}</Box>,
							},
							{
								id: "key",
								header: "Variable name",
								cell: (r) => (
									<Input
										value={r.key}
										onChange={({ detail }) =>
											setKeyOverrides((prev) => ({
												...prev,
												[r.secretName]: detail.value
													.toUpperCase()
													.replace(/[^A-Z0-9_]/g, "_"),
											}))
										}
									/>
								),
							},
							{
								id: "conflict",
								header: "",
								cell: (r) =>
									r.conflict && (
										<StatusIndicator type="warning">
											Already defined
										</StatusIndicator>
									),
							},
						]}
						empty={
							<Box textAlign="center" color="text-status-inactive">
								No secrets found for this provider.
							</Box>
						}
					/>
				</SpaceBetween>
			</Modal>
		</>
	);
};
