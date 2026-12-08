import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useFollow } from "~/components/console/use-follow";
import { api, type RouterOutputs } from "~/utils/api";

interface Props {
	dnsProviderId: string;
}

type Zone = RouterOutputs["dnsProvider"]["listZones"][number];

const RecordCount = ({
	dnsProviderId,
	zoneId,
}: {
	dnsProviderId: string;
	zoneId: string;
}) => {
	const { data, isPending, isError } = api.dnsProvider.listRecords.useQuery({
		dnsProviderId,
		zoneId,
	});

	if (isPending) {
		return <StatusIndicator type="loading">Loading</StatusIndicator>;
	}

	if (isError) {
		return <StatusIndicator type="warning">Unavailable</StatusIndicator>;
	}

	return data.length;
};

const ZoneLink = ({
	dnsProviderId,
	zone,
}: {
	dnsProviderId: string;
	zone: Zone;
}) => {
	const follow = useFollow();
	return (
		<Link
			href={`/dashboard/settings/dns/${dnsProviderId}/${zone.id}`}
			onFollow={follow}
		>
			{zone.name}
		</Link>
	);
};

export const ShowDnsZones = ({ dnsProviderId }: Props) => {
	const follow = useFollow();
	const { data: provider } = api.dnsProvider.one.useQuery({ dnsProviderId });
	const { data, isPending, isFetching, isError, error, refetch } =
		api.dnsProvider.listZones.useQuery({ dnsProviderId });

	const columns: TableProps.ColumnDefinition<Zone>[] = [
		{
			id: "name",
			header: "Domain",
			isRowHeader: true,
			sortingField: "name",
			cell: (zone) => <ZoneLink dnsProviderId={dnsProviderId} zone={zone} />,
		},
		{
			id: "records",
			header: "Records",
			cell: (zone) => (
				<RecordCount dnsProviderId={dnsProviderId} zoneId={zone.id} />
			),
		},
	];

	const { items, collectionProps, filterProps, filteredItemsCount, actions } =
		useCollection(data ?? [], {
			filtering: {
				filteringFunction: (zone, text) =>
					zone.name.toLowerCase().includes(text.toLowerCase()),
			},
			sorting: { defaultState: { sortingColumn: columns[0]! } },
		});
	const total = data?.length ?? 0;

	return (
		<SpaceBetween size="m">
			{isError && (
				<Alert type="error" header="Couldn't load the domains">
					{error?.message}
				</Alert>
			)}
			<Table
				{...collectionProps}
				variant="full-page"
				trackBy="id"
				items={items}
				loading={isPending}
				loadingText="Loading domains"
				columnDefinitions={columns}
				header={
					<Header
						variant="h1"
						counter={isPending ? undefined : `(${total})`}
						description="Domains this provider's credentials can manage. Open one to view and edit its DNS records."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									href="/dashboard/settings/dns"
									onFollow={follow}
									iconName="arrow-left"
								>
									DNS providers
								</Button>
								<Button
									iconName="refresh"
									ariaLabel="Refresh domains"
									loading={isFetching && !isPending}
									onClick={() => void refetch()}
								/>
							</SpaceBetween>
						}
					>
						{provider?.name ?? "Domains"}
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find domains"
						filteringAriaLabel="Find domains"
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
								<b>No domains found</b>
								<Box variant="p" color="inherit">
									These credentials can't reach any zone. Check that the token
									has access to at least one domain.
								</Box>
							</SpaceBetween>
						</Box>
					) : (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No matches</b>
								<Box variant="p" color="inherit">
									No domains match the filter.
								</Box>
								<Button onClick={() => actions.setFiltering("")}>
									Clear filter
								</Button>
							</SpaceBetween>
						</Box>
					)
				}
			/>
		</SpaceBetween>
	);
};
