import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { dnsProviderIcons } from "~/components/icons/dns-provider-icons";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";
import { HandleDnsProvider } from "./handle-dns-provider";

const providerLabels: Record<string, string> = {
	cloudflare: "Cloudflare",
	route53: "AWS Route53",
	porkbun: "Porkbun",
	infomaniak: "Infomaniak",
	ovh: "OVHcloud",
};

type Provider = RouterOutputs["dnsProvider"]["all"][number];

const providerHref = (provider: Provider) =>
	`/dashboard/settings/dns/${provider.dnsProviderId}`;

const NameCell = ({ provider }: { provider: Provider }) => {
	const follow = useFollow();
	return (
		<Link href={providerHref(provider)} onFollow={follow}>
			{provider.name}
		</Link>
	);
};

const COLUMNS: TableProps.ColumnDefinition<Provider>[] = [
	{
		id: "name",
		header: "Name",
		isRowHeader: true,
		sortingField: "name",
		cell: (provider) => <NameCell provider={provider} />,
	},
	{
		id: "type",
		header: "Provider",
		sortingField: "providerType",
		cell: (provider) => {
			const ProviderIcon = dnsProviderIcons[provider.providerType];
			return (
				<div className="flex items-center gap-2">
					{ProviderIcon && <ProviderIcon className="size-4 shrink-0" />}
					<span>
						{providerLabels[provider.providerType] ?? provider.providerType}
					</span>
				</div>
			);
		},
	},
];

type Dialog = { kind: "edit" | "delete"; provider: Provider } | null;

export const ShowDnsProviders = () => {
	const navigate = useNavigate();
	const [dialog, setDialog] = useState<Dialog>(null);
	const { mutateAsync } = api.dnsProvider.remove.useMutation();
	const { data, isPending, isFetching, refetch } =
		api.dnsProvider.all.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();

	const { items, collectionProps, filterProps, filteredItemsCount, actions } =
		useCollection(data ?? [], {
			filtering: {
				filteringFunction: (provider, text) => {
					const needle = text.toLowerCase();
					return (
						provider.name.toLowerCase().includes(needle) ||
						(providerLabels[provider.providerType] ?? provider.providerType)
							.toLowerCase()
							.includes(needle)
					);
				},
			},
			sorting: { defaultState: { sortingColumn: COLUMNS[0]! } },
			selection: { trackBy: "dnsProviderId", keepSelection: false },
		});
	const selected = collectionProps.selectedItems?.[0] ?? null;
	const total = data?.length ?? 0;

	const actionItems = [
		{ id: "view", text: "View domains" },
		...(permissions?.dnsProvider.update ? [{ id: "edit", text: "Edit" }] : []),
		...(permissions?.dnsProvider.delete
			? [{ id: "delete", text: "Delete" }]
			: []),
	];

	return (
		<>
			<Table
				{...collectionProps}
				variant="full-page"
				trackBy="dnsProviderId"
				selectionType="single"
				ariaLabels={{
					selectionGroupLabel: "DNS provider selection",
					itemSelectionLabel: (_, provider) => `Select ${provider.name}`,
				}}
				items={items}
				loading={isPending}
				loadingText="Loading DNS providers"
				columnDefinitions={COLUMNS}
				header={
					<Header
						variant="h1"
						counter={isPending ? undefined : `(${total})`}
						description="Connect a DNS provider so the A and CNAME records for a domain are created for you instead of by hand."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh DNS providers"
									loading={isFetching && !isPending}
									onClick={() => void refetch()}
								/>
								<ButtonDropdown
									disabled={!selected}
									items={actionItems}
									onItemClick={({ detail }) => {
										if (!selected) return;
										if (detail.id === "view") {
											void navigate({ href: providerHref(selected) });
											return;
										}
										setDialog({
											kind: detail.id as "edit" | "delete",
											provider: selected,
										});
									}}
								>
									Actions
								</ButtonDropdown>
								{permissions?.dnsProvider.create && <HandleDnsProvider />}
							</SpaceBetween>
						}
					>
						DNS providers
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find DNS providers"
						filteringAriaLabel="Find DNS providers"
						countText={
							filterProps.filteringText
								? `${filteredItemsCount} ${filteredItemsCount === 1 ? "match" : "matches"}`
								: undefined
						}
					/>
				}
				empty={
					total === 0 ? (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No DNS providers</b>
								<Box variant="p" color="inherit">
									Add Cloudflare, Route53 or another provider's credentials to
									manage domain records from here.
								</Box>
								{permissions?.dnsProvider.create && (
									<HandleDnsProvider>
										<Button>Add provider</Button>
									</HandleDnsProvider>
								)}
							</SpaceBetween>
						</Box>
					) : (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No matches</b>
								<Box variant="p" color="inherit">
									No DNS providers match the filter.
								</Box>
								<Button onClick={() => actions.setFiltering("")}>
									Clear filter
								</Button>
							</SpaceBetween>
						</Box>
					)
				}
			/>
			{dialog?.kind === "edit" && (
				<HandleDnsProvider
					dnsProviderId={dialog.provider.dnsProviderId}
					open
					onOpenChange={(open) => !open && setDialog(null)}
				/>
			)}
			<DialogAction
				open={dialog?.kind === "delete"}
				onOpenChange={(open) => !open && setDialog(null)}
				title={`Delete ${dialog?.provider.name ?? "DNS provider"}?`}
				description="Domains that rely on this provider to manage their records will need to be updated by hand."
				confirmLabel="Delete"
				onClick={async () => {
					if (!dialog) return;
					const { provider } = dialog;
					await mutateAsync({ dnsProviderId: provider.dnsProviderId })
						.then(() => {
							notify("success", {
								header: `Deleted DNS provider ${provider.name}`,
							});
							refetch();
						})
						.catch(() => {
							notify("error", {
								header: "Couldn't delete the DNS provider",
							});
						});
				}}
			/>
		</>
	);
};
