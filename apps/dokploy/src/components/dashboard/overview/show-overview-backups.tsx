import { useCollection } from "@cloudscape-design/collection-hooks";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import type { OverviewBackup } from "@dokploy/server/services/overview-shared";
import { useMemo, useState } from "react";
import { useFollow } from "~/components/console/use-follow";
import { api } from "~/utils/api";

const STATUS: Record<string, StatusIndicatorProps.Type> = {
	done: "success",
	running: "in-progress",
	error: "error",
	cancelled: "stopped",
};

const ALL = { value: "all", label: "" };

const detailHref = (row: OverviewBackup) =>
	row.projectId && row.environmentId && row.serviceOwnerId
		? `/dashboard/project/${row.projectId}/environment/${row.environmentId}/services/${row.serviceOwnerType}/${row.serviceOwnerId}`
		: null;

const optionsOf = (entries: Map<string, string>, all: string) => [
	{ value: "all", label: all },
	...Array.from(entries, ([value, label]) => ({ value, label })),
];

export const ShowOverviewBackups = () => {
	const follow = useFollow();
	const {
		data: backups = [],
		isFetching,
		isFetched,
		isError,
		refetch,
	} = api.overview.backups.useQuery(undefined, {
		staleTime: Number.POSITIVE_INFINITY,
		refetchOnWindowFocus: false,
	});
	const [destination, setDestination] = useState(ALL);
	const [service, setService] = useState(ALL);

	const destinationOptions = useMemo(
		() =>
			optionsOf(
				new Map(backups.map((r) => [r.destinationId, r.destinationName])),
				"All destinations",
			),
		[backups],
	);
	const serviceOptions = useMemo(
		() =>
			optionsOf(
				new Map(
					backups
						.filter((r) => r.serviceOwnerId)
						.map((r) => [r.serviceOwnerId as string, r.serviceName]),
				),
				"All services",
			),
		[backups],
	);

	const rows = useMemo(
		() =>
			backups.filter(
				(r) =>
					(destination.value === "all" ||
						r.destinationId === destination.value) &&
					(service.value === "all" || r.serviceOwnerId === service.value),
			),
		[backups, destination, service],
	);

	const { items, collectionProps, paginationProps } = useCollection(rows, {
		sorting: {
			defaultState: {
				sortingColumn: { sortingField: "createdAt" },
				isDescending: true,
			},
		},
		pagination: { pageSize: 50 },
	});

	return (
		<Table
			{...collectionProps}
			variant="container"
			loading={isFetching && !isFetched}
			loadingText="Loading backups"
			items={items}
			trackBy="deploymentId"
			header={
				<Header
					counter={isFetched ? `(${rows.length})` : undefined}
					description="Database and volume backup runs across all services."
					actions={
						<Button
							iconName="refresh"
							loading={isFetching}
							onClick={() => refetch()}
						>
							Refresh
						</Button>
					}
				>
					Backups
				</Header>
			}
			filter={
				<SpaceBetween direction="horizontal" size="xs">
					<Select
						selectedOption={
							destination.value === "all" ? destinationOptions[0]! : destination
						}
						onChange={({ detail }) =>
							setDestination(detail.selectedOption as typeof ALL)
						}
						options={destinationOptions}
						filteringType="auto"
					/>
					<Select
						selectedOption={
							service.value === "all" ? serviceOptions[0]! : service
						}
						onChange={({ detail }) =>
							setService(detail.selectedOption as typeof ALL)
						}
						options={serviceOptions}
						filteringType="auto"
					/>
				</SpaceBetween>
			}
			pagination={<Pagination {...paginationProps} />}
			empty={
				isError ? (
					<Box textAlign="center" color="inherit" padding="l">
						<b>Couldn't load backups</b>
						<Box padding={{ top: "s" }}>
							<Button onClick={() => refetch()}>Retry</Button>
						</Box>
					</Box>
				) : (
					<Box textAlign="center" color="inherit" padding="l">
						No backups match the filters.
					</Box>
				)
			}
			columnDefinitions={[
				{
					id: "createdAt",
					header: "Date",
					sortingField: "createdAt",
					cell: (r) => new Date(r.createdAt).toLocaleString(),
				},
				{
					id: "service",
					header: "Service",
					isRowHeader: true,
					sortingField: "serviceName",
					cell: (r) => {
						const href = detailHref(r);
						return href ? (
							<Link href={href} onFollow={follow}>
								{r.serviceName}
							</Link>
						) : (
							r.serviceName
						);
					},
				},
				{
					id: "destination",
					header: "Destination",
					sortingField: "destinationName",
					cell: (r) => r.destinationName,
				},
				{
					id: "kind",
					header: "Kind",
					cell: (r) => (
						<Badge>{r.kind === "backup" ? "Database" : "Volume"}</Badge>
					),
				},
				{
					id: "status",
					header: "Status",
					sortingField: "status",
					cell: (r) =>
						r.status ? (
							<StatusIndicator type={STATUS[r.status] ?? "info"}>
								{r.status}
							</StatusIndicator>
						) : (
							"-"
						),
				},
			]}
		/>
	);
};
