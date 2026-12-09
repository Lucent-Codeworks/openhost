import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useMemo, useState } from "react";
import { api, type RouterOutputs } from "~/utils/api";

interface Props {
	serverId?: string;
}

type DockerEvent = RouterOutputs["docker"]["getEvents"]["events"][number];
type EventRow = DockerEvent & { key: string };

const RANGE_OPTIONS = [
	{ label: "Last 5 minutes", value: "5" },
	{ label: "Last 15 minutes", value: "15" },
	{ label: "Last hour", value: "60" },
	{ label: "Last 6 hours", value: "360" },
	{ label: "Last 24 hours", value: "1440" },
];

const ACTION_STATUS: Record<string, StatusIndicatorProps.Type> = {
	create: "success",
	start: "success",
	pull: "success",
	connect: "success",
	die: "error",
	destroy: "error",
	kill: "error",
	stop: "stopped",
	remove: "stopped",
	disconnect: "stopped",
	pause: "warning",
	unpause: "warning",
};

const getResource = (event: DockerEvent) =>
	event.Actor?.Attributes?.name ?? event.Actor?.ID ?? "-";

const getAttributesText = (event: DockerEvent) =>
	Object.entries(event.Actor?.Attributes ?? {})
		.filter(([key]) => key !== "name")
		.map(([key, value]) => `${key}=${value}`)
		.join(" ") || "-";

export const ShowDockerEvents = ({ serverId }: Props) => {
	const [range, setRange] = useState(RANGE_OPTIONS[1]!);
	const { data, isLoading, isRefetching, refetch, error } =
		api.docker.getEvents.useQuery({ serverId, minutes: Number(range.value) });

	const events = useMemo<EventRow[]>(
		() =>
			(data?.events ?? []).map((event, index) => ({
				...event,
				key: `${event.time}-${event.Action}-${index}`,
			})),
		[data],
	);

	const {
		items,
		collectionProps,
		filterProps,
		filteredItemsCount,
		paginationProps,
	} = useCollection(events, {
		filtering: {
			filteringFunction: (event, text) => {
				const query = text.toLowerCase();
				return [
					event.Type,
					event.Action,
					event.Actor?.Attributes?.name,
					event.Actor?.ID,
				].some((v) => v?.toLowerCase().includes(query));
			},
			empty: (
				<Box textAlign="center" color="inherit">
					No events in this time range.
				</Box>
			),
			noMatch: (
				<Box textAlign="center" color="inherit">
					No events match the filter.
				</Box>
			),
		},
		sorting: {
			defaultState: {
				sortingColumn: { sortingField: "time" },
				isDescending: true,
			},
		},
		pagination: { pageSize: 25 },
	});

	return (
		<Table
			{...collectionProps}
			variant="container"
			loading={isLoading}
			loadingText="Loading events"
			items={items}
			trackBy="key"
			header={
				<Header
					variant="h2"
					counter={data ? `(${events.length})` : undefined}
					description='Events reported by the Docker daemon, like running "docker events".'
					actions={
						<Button
							iconName="refresh"
							ariaLabel="Refresh events"
							loading={isRefetching}
							onClick={() => refetch()}
						/>
					}
				>
					Events
				</Header>
			}
			filter={
				<SpaceBetween size="s">
					{error && <Alert type="error">{error.message}</Alert>}
					<div className="flex flex-wrap items-center gap-2">
						<div className="min-w-60 flex-1">
							<TextFilter
								{...filterProps}
								filteringPlaceholder="Find by type, action or name"
								countText={`${filteredItemsCount} ${filteredItemsCount === 1 ? "match" : "matches"}`}
							/>
						</div>
						<Select
							selectedOption={range}
							onChange={({ detail }) =>
								setRange(detail.selectedOption as typeof range)
							}
							options={RANGE_OPTIONS}
							ariaLabel="Time range"
						/>
					</div>
				</SpaceBetween>
			}
			pagination={<Pagination {...paginationProps} />}
			columnDefinitions={[
				{
					id: "time",
					header: "Time",
					sortingField: "time",
					cell: (e) =>
						e.time ? new Date(e.time * 1000).toLocaleTimeString() : "-",
				},
				{
					id: "type",
					header: "Type",
					sortingField: "Type",
					cell: (e) => e.Type ?? "unknown",
				},
				{
					id: "action",
					header: "Action",
					sortingField: "Action",
					cell: (e) => (
						<StatusIndicator
							type={(e.Action && ACTION_STATUS[e.Action]) || "info"}
						>
							{e.Action ?? "-"}
						</StatusIndicator>
					),
				},
				{
					id: "resource",
					header: "Resource",
					sortingComparator: (a, b) =>
						getResource(a).localeCompare(getResource(b)),
					cell: (e) => (
						<span className="block max-w-56 truncate" title={getResource(e)}>
							<Box variant="code">{getResource(e)}</Box>
						</span>
					),
				},
				{
					id: "attributes",
					header: "Attributes",
					cell: (e) => (
						<span
							className="block max-w-96 truncate"
							title={getAttributesText(e)}
						>
							<Box fontSize="body-s" color="text-body-secondary">
								{getAttributesText(e)}
							</Box>
						</span>
					),
				},
			]}
		/>
	);
};
