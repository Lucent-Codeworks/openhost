import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { vaultProviderIcons } from "~/components/icons/vault-provider-icons";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";
import { HandleVaultProvider } from "./handle-vault-provider";

type VaultProvider = RouterOutputs["vaultProvider"]["all"][number];

const providerLabels: Record<string, string> = {
	hashicorp: "HashiCorp Vault",
	infisical: "Infisical",
	aws: "AWS Secrets Manager",
	"aws-parameter-store": "AWS Parameter Store",
	doppler: "Doppler",
	azure: "Azure Key Vault",
	scaleway: "Scaleway Secret Manager",
	phase: "Phase",
};

const COLUMNS: TableProps.ColumnDefinition<VaultProvider>[] = [
	{
		id: "name",
		header: "Name",
		isRowHeader: true,
		sortingField: "name",
		cell: (p) => p.name,
	},
	{
		id: "provider",
		header: "Provider",
		sortingField: "providerType",
		cell: (p) => {
			const ProviderIcon = vaultProviderIcons[p.providerType];
			return (
				<div className="flex items-center gap-2">
					<ProviderIcon className="size-4 shrink-0" />
					<span>{providerLabels[p.providerType] ?? p.providerType}</span>
				</div>
			);
		},
	},
	{
		id: "access",
		header: "Access",
		sortingComparator: (a, b) => a.assignments.length - b.assignments.length,
		cell: (p) =>
			p.assignments.length === 0 ? (
				<StatusIndicator type="warning">Not assigned</StatusIndicator>
			) : (
				<StatusIndicator type="success">
					{p.assignments.length}{" "}
					{p.assignments.length === 1 ? "project" : "projects"}
				</StatusIndicator>
			),
	},
	{
		id: "reference",
		header: "Reference",
		cell: (p) => <Box variant="code">{`\${{vault.${p.name}.…}}`}</Box>,
	},
];

export const ShowVaultProviders = () => {
	const { mutateAsync } = api.vaultProvider.remove.useMutation();
	const { data, isPending, isFetching, refetch } =
		api.vaultProvider.all.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const [dialog, setDialog] = useState<"create" | "edit" | "delete" | null>(
		null,
	);

	const { items, collectionProps, filterProps, filteredItemsCount, actions } =
		useCollection(data ?? [], {
			filtering: {
				filteringFunction: (item, text) => {
					const needle = text.toLowerCase();
					return [
						item.name,
						providerLabels[item.providerType] ?? item.providerType,
					].some((value) => value.toLowerCase().includes(needle));
				},
			},
			sorting: { defaultState: { sortingColumn: COLUMNS[0]! } },
			selection: { trackBy: "vaultProviderId", keepSelection: false },
		});
	const selected = collectionProps.selectedItems?.[0];
	const total = data?.length ?? 0;
	const canCreate = !!permissions?.vaultProvider.create;

	const actionItems = [
		...(permissions?.vaultProvider.update
			? [{ id: "edit", text: "Edit" }]
			: []),
		...(permissions?.vaultProvider.delete
			? [{ id: "delete", text: "Delete" }]
			: []),
	];

	return (
		<>
			<Table
				{...collectionProps}
				variant="full-page"
				trackBy="vaultProviderId"
				selectionType="single"
				ariaLabels={{
					selectionGroupLabel: "Secrets provider selection",
					itemSelectionLabel: (_, p) => `Select ${p.name}`,
				}}
				items={items}
				loading={isPending}
				loadingText="Loading secrets providers"
				columnDefinitions={COLUMNS}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={isPending ? undefined : `(${total})`}
						description={
							<>
								Connect external secret managers and reference their secrets in
								environment variables with{" "}
								<Box variant="code">{"${{vault.<name>.<secret>}}"}</Box>.
							</>
						}
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh secrets providers"
									loading={isFetching && !isPending}
									onClick={() => void refetch()}
								/>
								<ButtonDropdown
									disabled={!selected || actionItems.length === 0}
									items={actionItems}
									onItemClick={({ detail }) =>
										setDialog(detail.id as "edit" | "delete")
									}
								>
									Actions
								</ButtonDropdown>
								{canCreate && (
									<Button variant="primary" onClick={() => setDialog("create")}>
										Add provider
									</Button>
								)}
							</SpaceBetween>
						}
					>
						Secrets providers
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find secrets providers"
						filteringAriaLabel="Find secrets providers"
						countText={`${filteredItemsCount ?? 0} ${filteredItemsCount === 1 ? "match" : "matches"}`}
					/>
				}
				empty={
					total === 0 ? (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No secrets providers</b>
								<Box variant="p" color="inherit">
									You don't have any secrets providers configured.
								</Box>
								{canCreate && (
									<Button onClick={() => setDialog("create")}>
										Add provider
									</Button>
								)}
							</SpaceBetween>
						</Box>
					) : (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No matches</b>
								<Button onClick={() => actions.setFiltering("")}>
									Clear filter
								</Button>
							</SpaceBetween>
						</Box>
					)
				}
			/>
			<HandleVaultProvider
				open={dialog === "create"}
				onOpenChange={(open) => !open && setDialog(null)}
			/>
			{selected && (
				<HandleVaultProvider
					vaultProviderId={selected.vaultProviderId}
					open={dialog === "edit"}
					onOpenChange={(open) => !open && setDialog(null)}
				/>
			)}
			{selected && (
				<DialogAction
					open={dialog === "delete"}
					onOpenChange={(open) => !open && setDialog(null)}
					title={`Delete ${selected.name}?`}
					confirmLabel="Delete"
					description="Deployments that reference this provider will fail. You can't undo this action."
					onClick={async () => {
						await mutateAsync({ vaultProviderId: selected.vaultProviderId })
							.then(() => {
								notify("success", {
									header: `Deleted secrets provider ${selected.name}`,
								});
								refetch();
							})
							.catch(() => {
								notify("error", {
									header: "Couldn't delete the secrets provider",
								});
							});
					}}
				/>
			)}
		</>
	);
};
