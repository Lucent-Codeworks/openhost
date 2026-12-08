import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useState } from "react";
import { ContainerActionsMenu } from "~/components/dashboard/docker/container-actions-menu";
import { api, type RouterOutputs } from "~/utils/api";

export type Container = NonNullable<
	RouterOutputs["docker"]["getContainers"]
>[0];

interface Props {
	serverId?: string;
}

const CONTAINER_STATES = [
	"running",
	"exited",
	"paused",
	"restarting",
	"created",
	"removing",
	"dead",
];

const stateType = (state: string): StatusIndicatorProps.Type =>
	state === "running"
		? "success"
		: state === "exited" || state === "dead"
			? "error"
			: state === "restarting"
				? "in-progress"
				: "stopped";

const ALL = { value: "all", label: "All states" };

export const ShowContainers = ({ serverId }: Props) => {
	const { data, isPending, refetch, isRefetching } =
		api.docker.getContainers.useQuery(
			{ serverId },
			{ refetchInterval: 10_000 },
		);
	const [stateFilter, setStateFilter] = useState(ALL);

	const rows = (data ?? []).filter(
		(c) => stateFilter.value === "all" || c.state === stateFilter.value,
	);
	const {
		items,
		collectionProps,
		filterProps,
		filteredItemsCount,
		paginationProps,
	} = useCollection(rows, {
		filtering: {
			fields: ["name", "image"],
			empty: (
				<Box textAlign="center" color="inherit">
					No containers.
				</Box>
			),
			noMatch: (
				<Box textAlign="center" color="inherit">
					No containers match the filter.
				</Box>
			),
		},
		sorting: { defaultState: { sortingColumn: { sortingField: "name" } } },
		pagination: { pageSize: 25 },
	});

	return (
		<Table
			{...collectionProps}
			variant="full-page"
			stickyHeader
			loading={isPending}
			loadingText="Loading containers"
			items={items}
			trackBy="containerId"
			header={
				<Header
					variant="awsui-h1-sticky"
					counter={data ? `(${data.length})` : undefined}
					description="Every container on the server."
					actions={
						<Button
							iconName="refresh"
							ariaLabel="Refresh containers"
							loading={isRefetching}
							onClick={() => refetch()}
						/>
					}
				>
					Containers
				</Header>
			}
			filter={
				<div className="flex flex-wrap items-center gap-2">
					<div className="min-w-60 flex-1">
						<TextFilter
							{...filterProps}
							filteringPlaceholder="Find by name or image"
							countText={`${filteredItemsCount} ${filteredItemsCount === 1 ? "match" : "matches"}`}
						/>
					</div>
					<Select
						selectedOption={stateFilter}
						onChange={({ detail }) =>
							setStateFilter(detail.selectedOption as typeof ALL)
						}
						options={[
							ALL,
							...CONTAINER_STATES.map((s) => ({ value: s, label: s })),
						]}
						ariaLabel="Filter by state"
					/>
				</div>
			}
			pagination={<Pagination {...paginationProps} />}
			columnDefinitions={[
				{
					id: "name",
					header: "Name",
					isRowHeader: true,
					sortingField: "name",
					cell: (c) => c.name,
				},
				{
					id: "state",
					header: "State",
					sortingField: "state",
					cell: (c) => (
						<StatusIndicator type={stateType(c.state)}>
							{c.state}
						</StatusIndicator>
					),
				},
				{
					id: "status",
					header: "Status",
					sortingField: "status",
					cell: (c) => c.status,
				},
				{
					id: "image",
					header: "Image",
					sortingField: "image",
					cell: (c) => <Box variant="code">{c.image}</Box>,
				},
				{
					id: "ports",
					header: "Ports",
					cell: (c) => (
						<span className="block max-w-64 truncate" title={c.ports}>
							{c.ports || "-"}
						</span>
					),
				},
				{
					id: "actions",
					header: <span className="sr-only">Actions</span>,
					cell: (c) => (
						<ContainerActionsMenu
							container={c}
							serverId={c.serverId ?? undefined}
							onActionComplete={() => refetch()}
							extended
						/>
					),
				},
			]}
		/>
	);
};
