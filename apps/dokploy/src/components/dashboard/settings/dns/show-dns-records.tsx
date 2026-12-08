import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import CollectionPreferences from "@cloudscape-design/components/collection-preferences";
import Header from "@cloudscape-design/components/header";
import Icon from "@cloudscape-design/components/icon";
import Link from "@cloudscape-design/components/link";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { Cloud, CloudOff } from "lucide-react";
import { useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import {
	PAGE_SIZE_OPTIONS,
	useCollectionPreferences,
} from "~/components/console/shared/use-collection-preferences";
import { useFollow } from "~/components/console/use-follow";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import {
	DNS_RECORD_TYPES,
	DnsRecordPanel,
	type DnsRecordValue,
	PROXIABLE_TYPES,
} from "./dns-record-panel";
import { DnsRecordTypeBadge } from "./dns-record-type-badge";

interface Props {
	dnsProviderId: string;
	zoneId: string;
}

const ALL_TYPES = "all";

const isEditable = (record: DnsRecordValue) =>
	(DNS_RECORD_TYPES as readonly string[]).includes(record.type);

const ProxyCell = ({ record }: { record: DnsRecordValue }) => {
	if (!PROXIABLE_TYPES.includes(record.type)) return "-";
	const proxied = !!record.proxied;
	return (
		<div className="flex items-center gap-1">
			<Icon
				svg={proxied ? <Cloud /> : <CloudOff />}
				variant={proxied ? "warning" : "subtle"}
			/>
			<span>{proxied ? "Proxied" : "DNS only"}</span>
		</div>
	);
};

const COLUMN_LABELS: Record<string, string> = {
	type: "Type",
	name: "Name",
	content: "Value",
	ttl: "TTL",
	proxied: "Proxy",
};

const DEFAULT_PREFERENCES = {
	pageSize: 25,
	contentDisplay: Object.keys(COLUMN_LABELS).map((id) => ({
		id,
		visible: true,
	})),
};

type Dialog =
	| { kind: "create" }
	| { kind: "edit" | "delete"; record: DnsRecordValue }
	| null;

export const ShowDnsRecords = ({ dnsProviderId, zoneId }: Props) => {
	const utils = api.useUtils();
	const follow = useFollow();
	const [dialog, setDialog] = useState<Dialog>(null);
	const [typeFilter, setTypeFilter] = useState(ALL_TYPES);
	const [preferences, setPreferences] = useCollectionPreferences(
		"dns-records",
		DEFAULT_PREFERENCES,
	);

	const { data: provider } = api.dnsProvider.one.useQuery({ dnsProviderId });
	const { data: zones } = api.dnsProvider.listZones.useQuery({ dnsProviderId });
	const { data, isPending, isFetching, isError, error, refetch } =
		api.dnsProvider.listRecords.useQuery({ dnsProviderId, zoneId });
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { mutateAsync: deleteRecord } =
		api.dnsProvider.deleteRecord.useMutation();

	const zoneName = zones?.find((zone) => zone.id === zoneId)?.name ?? "";
	const isCloudflare = provider?.providerType === "cloudflare";
	const canWrite = !!permissions?.dnsProvider.update;
	const canDelete = !!permissions?.dnsProvider.delete;

	const openEdit = (record: DnsRecordValue) =>
		setDialog({ kind: "edit", record });

	const availableTypes = useMemo(
		() => [...new Set((data ?? []).map((record) => record.type))].sort(),
		[data],
	);

	const typeFiltered = useMemo(
		() =>
			(data ?? []).filter(
				(record) => typeFilter === ALL_TYPES || record.type === typeFilter,
			),
		[data, typeFilter],
	);

	const handleDelete = async (record: DnsRecordValue) => {
		await deleteRecord({ dnsProviderId, zoneId, recordId: record.id })
			.then(() => {
				notify("success", {
					header: `Deleted ${record.type} record ${record.name}`,
				});
				utils.dnsProvider.listRecords.invalidate({ dnsProviderId, zoneId });
			})
			.catch(() => {
				notify("error", { header: "Couldn't delete the record" });
			});
	};

	const columns: TableProps.ColumnDefinition<DnsRecordValue>[] = [
		{
			id: "type",
			header: "Type",
			sortingField: "type",
			cell: (record) => <DnsRecordTypeBadge type={record.type} />,
		},
		{
			id: "name",
			header: "Name",
			isRowHeader: true,
			sortingField: "name",
			maxWidth: 320,
			cell: (record) =>
				canWrite && isEditable(record) ? (
					<Link
						onFollow={(event) => {
							event.preventDefault();
							openEdit(record);
						}}
					>
						{record.name}
					</Link>
				) : (
					record.name
				),
		},
		{
			id: "content",
			header: "Value",
			sortingField: "content",
			maxWidth: 420,
			cell: (record) => (
				<span className="block truncate" title={record.content}>
					<Box variant="code">{record.content}</Box>
				</span>
			),
		},
		{
			id: "ttl",
			header: "TTL",
			sortingField: "ttl",
			cell: (record) => (record.ttl === 1 ? "Auto" : record.ttl),
		},
		...(isCloudflare
			? [
					{
						id: "proxied",
						header: "Proxy",
						sortingComparator: (a: DnsRecordValue, b: DnsRecordValue) =>
							Number(!!a.proxied) - Number(!!b.proxied),
						cell: (record: DnsRecordValue) => <ProxyCell record={record} />,
					},
				]
			: []),
	];

	const {
		items,
		collectionProps,
		filterProps,
		filteredItemsCount,
		paginationProps,
		actions,
	} = useCollection(typeFiltered, {
		filtering: {
			filteringFunction: (record, text) => {
				const query = text.trim().toLowerCase();
				return (
					record.name.toLowerCase().includes(query) ||
					record.content.toLowerCase().includes(query) ||
					record.type.toLowerCase().includes(query)
				);
			},
		},
		sorting: { defaultState: { sortingColumn: columns[1]! } },
		pagination: { pageSize: preferences.pageSize },
		selection: { trackBy: "id", keepSelection: false },
	});
	const selected = collectionProps.selectedItems?.[0] ?? null;
	const total = data?.length ?? 0;
	const hasFilters = !!filterProps.filteringText || typeFilter !== ALL_TYPES;

	const typeOptions = [
		{ value: ALL_TYPES, label: "All types" },
		...availableTypes.map((type) => ({ value: type, label: type })),
	];

	const actionItems = [
		...(canWrite
			? [
					{
						id: "edit",
						text: "Edit",
						disabled: !selected || !isEditable(selected),
						disabledReason: "This record type can't be edited here.",
					},
				]
			: []),
		...(canDelete ? [{ id: "delete", text: "Delete" }] : []),
	];

	const clearFilters = () => {
		actions.setFiltering("");
		setTypeFilter(ALL_TYPES);
	};

	return (
		<SpaceBetween size="m">
			{isError && (
				<Alert type="error" header="Couldn't load the records">
					{error?.message}
				</Alert>
			)}
			<Table
				{...collectionProps}
				variant="full-page"
				resizableColumns
				trackBy="id"
				selectionType={canWrite || canDelete ? "single" : undefined}
				ariaLabels={{
					selectionGroupLabel: "Record selection",
					itemSelectionLabel: (_, record) =>
						`Select ${record.type} record ${record.name}`,
				}}
				items={items}
				loading={isPending}
				loadingText="Loading records"
				columnDefinitions={columns}
				columnDisplay={preferences.contentDisplay}
				header={
					<Header
						variant="h1"
						counter={
							isPending
								? undefined
								: hasFilters
									? `(${filteredItemsCount ?? 0}/${total})`
									: `(${total})`
						}
						description={`Records managed through ${provider?.name ?? "this provider"}. Changes are written straight to the provider.`}
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									href={`/dashboard/settings/dns/${dnsProviderId}`}
									onFollow={follow}
									iconName="arrow-left"
								>
									Domains
								</Button>
								<Button
									iconName="refresh"
									ariaLabel="Refresh records"
									loading={isFetching && !isPending}
									onClick={() => void refetch()}
								/>
								{actionItems.length > 0 && (
									<ButtonDropdown
										disabled={!selected}
										items={actionItems}
										onItemClick={({ detail }) => {
											if (!selected) return;
											setDialog({
												kind: detail.id as "edit" | "delete",
												record: selected,
											});
										}}
									>
										Actions
									</ButtonDropdown>
								)}
								{canWrite && (
									<Button
										variant="primary"
										onClick={() => setDialog({ kind: "create" })}
									>
										Create record
									</Button>
								)}
							</SpaceBetween>
						}
					>
						{zoneName || "DNS records"}
					</Header>
				}
				filter={
					<div className="flex flex-wrap items-start gap-2">
						<div className="min-w-60 flex-1">
							<TextFilter
								{...filterProps}
								filteringPlaceholder="Find records by name, value or type"
								filteringAriaLabel="Find records"
								countText={
									hasFilters
										? `${filteredItemsCount} ${filteredItemsCount === 1 ? "match" : "matches"}`
										: undefined
								}
							/>
						</div>
						<div className="w-40">
							<Select
								selectedOption={
									typeOptions.find((o) => o.value === typeFilter) ?? null
								}
								onChange={({ detail }) =>
									setTypeFilter(detail.selectedOption.value ?? ALL_TYPES)
								}
								options={typeOptions}
								ariaLabel="Filter by record type"
							/>
						</div>
					</div>
				}
				pagination={<Pagination {...paginationProps} />}
				preferences={
					<CollectionPreferences
						title="Preferences"
						confirmLabel="Confirm"
						cancelLabel="Cancel"
						preferences={preferences}
						onConfirm={({ detail }) => setPreferences(detail)}
						pageSizePreference={{
							title: "Page size",
							options: PAGE_SIZE_OPTIONS,
						}}
						contentDisplayPreference={{
							title: "Column preferences",
							options: columns.map((c) => ({
								id: c.id as string,
								label: COLUMN_LABELS[c.id as string] ?? (c.id as string),
								alwaysVisible: c.id === "name",
							})),
						}}
					/>
				}
				empty={
					total === 0 ? (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No records in this zone</b>
								<Box variant="p" color="inherit">
									Add an A or CNAME record to point this domain at one of your
									servers.
								</Box>
								{canWrite && (
									<Button onClick={() => setDialog({ kind: "create" })}>
										Create record
									</Button>
								)}
							</SpaceBetween>
						</Box>
					) : (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No matches</b>
								<Box variant="p" color="inherit">
									No records match the current filters.
								</Box>
								<Button onClick={clearFilters}>Clear filters</Button>
							</SpaceBetween>
						</Box>
					)
				}
			/>
			{canWrite && (dialog?.kind === "create" || dialog?.kind === "edit") && (
				<DnsRecordPanel
					key={dialog.kind === "edit" ? dialog.record.id : "new"}
					dnsProviderId={dnsProviderId}
					zoneId={zoneId}
					zoneName={zoneName}
					record={dialog.kind === "edit" ? dialog.record : null}
					onClose={() => setDialog(null)}
				/>
			)}
			<DialogAction
				open={dialog?.kind === "delete"}
				onOpenChange={(open) => !open && setDialog(null)}
				title="Delete record?"
				description={
					dialog?.kind === "delete"
						? `Delete the ${dialog.record.type} record "${dialog.record.name}"? This removes it from the DNS provider, not just from openhost.`
						: undefined
				}
				confirmLabel="Delete"
				onClick={() =>
					dialog?.kind === "delete" ? handleDelete(dialog.record) : undefined
				}
			/>
		</SpaceBetween>
	);
};
