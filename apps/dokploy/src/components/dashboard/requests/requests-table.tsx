import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import Multiselect, {
	type MultiselectProps,
} from "@cloudscape-design/components/multiselect";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { format } from "date-fns";
import { useState } from "react";
import { api } from "~/utils/api";
import type { DateRange, LogEntry } from "./show-requests";

const STATUS_OPTIONS = [
	{ label: "100 - 199", value: "info" },
	{ label: "200 - 299", value: "success" },
	{ label: "300 - 399", value: "redirect" },
	{ label: "400 - 499", value: "client" },
	{ label: "500 - 599", value: "server" },
];

const PAGE_SIZE = 10;

const statusColor = (status: number) =>
	status >= 400 ? "red" : status >= 200 && status < 300 ? "green" : "grey";

const formatDuration = (nanos: number) => {
	const ms = nanos / 1_000_000;
	if (ms < 1) return `${(nanos / 1000).toFixed(2)} µs`;
	if (ms < 1000) return `${ms.toFixed(2)} ms`;
	return `${(ms / 1000).toFixed(2)} s`;
};

const StatusBadge = ({ status }: { status: number }) =>
	status ? (
		<Badge color={statusColor(status)}>{status}</Badge>
	) : (
		<Badge>N/A</Badge>
	);

const formatValue = (key: string, value: unknown) => {
	if (typeof value === "object" && value !== null)
		return <pre>{JSON.stringify(value, null, 2)}</pre>;
	if (key === "Duration" || key === "OriginDuration" || key === "Overhead")
		return formatDuration(Number(value));
	if (key === "DownstreamStatus" || key === "OriginStatus")
		return <StatusBadge status={Number(value)} />;
	if (key === "RequestAddr")
		return (
			<CopyToClipboard
				variant="inline"
				textToCopy={String(value)}
				copySuccessText="Copied"
				copyErrorText="Couldn't copy"
			/>
		);
	return String(value ?? "-");
};

const download = (entry: LogEntry) => {
	const a = document.createElement("a");
	a.href = `data:text/plain;charset=utf-8,${encodeURIComponent(JSON.stringify(entry, null, 2))}`;
	a.download = "request.json";
	a.click();
};

export const RequestsTable = ({ dateRange }: { dateRange: DateRange }) => {
	const [search, setSearch] = useState("");
	const [statuses, setStatuses] = useState<readonly MultiselectProps.Option[]>(
		[],
	);
	const [page, setPage] = useState(1);
	const [sorting, setSorting] = useState<{
		column?: TableProps.SortingColumn<LogEntry>;
		descending?: boolean;
	}>({});
	const [selected, setSelected] = useState<LogEntry>();

	const sortId = sorting.column?.sortingField;
	const { data, isLoading, isError, error } =
		api.settings.readStatsLogs.useQuery(
			{
				sort: sortId ? { id: sortId, desc: !!sorting.descending } : undefined,
				page: { pageIndex: page - 1, pageSize: PAGE_SIZE },
				search,
				status: statuses.map((s) => s.value as string),
				dateRange: {
					start: dateRange.from?.toISOString(),
					end: dateRange.to?.toISOString(),
				},
			},
			{ refetchInterval: 1333 },
		);
	const total = data?.totalCount ?? 0;

	return (
		<>
			<Table
				variant="embedded"
				loading={isLoading}
				loadingText="Loading requests"
				items={data?.data ?? []}
				wrapLines
				sortingColumn={sorting.column}
				sortingDescending={sorting.descending}
				onSortingChange={({ detail }) =>
					setSorting({
						column: detail.sortingColumn,
						descending: detail.isDescending,
					})
				}
				onRowClick={({ detail }) => setSelected(detail.item)}
				header={
					<Header
						counter={`(${total})`}
						description="Select a request to see all its fields."
					>
						Requests
					</Header>
				}
				filter={
					<SpaceBetween direction="horizontal" size="xs">
						<TextFilter
							filteringText={search}
							filteringPlaceholder="Filter by hostname"
							onChange={({ detail }) => {
								setSearch(detail.filteringText);
								setPage(1);
							}}
						/>
						<Multiselect
							selectedOptions={statuses}
							onChange={({ detail }) => {
								setStatuses(detail.selectedOptions);
								setPage(1);
							}}
							options={STATUS_OPTIONS}
							placeholder="Status"
							hideTokens
						/>
					</SpaceBetween>
				}
				pagination={
					<Pagination
						currentPageIndex={page}
						pagesCount={Math.max(1, Math.ceil(total / PAGE_SIZE))}
						onChange={({ detail }) => setPage(detail.currentPageIndex)}
					/>
				}
				empty={
					<Box textAlign="center" color="inherit" padding="l">
						{isError ? error?.message : "No requests."}
					</Box>
				}
				columnDefinitions={[
					{
						id: "level",
						header: "Level",
						cell: (log) => log.level,
					},
					{
						id: "request",
						header: "Request",
						isRowHeader: true,
						sortingField: "RequestPath",
						cell: (log) => (
							<SpaceBetween size="xxs">
								<span className="break-all">
									<b>{log.RequestMethod}</b> {log.RequestAddr}
									{log.RequestPath}
								</span>
								<SpaceBetween direction="horizontal" size="xs">
									<StatusBadge
										status={log.OriginStatus || log.DownstreamStatus}
									/>
									<Box variant="small">{formatDuration(log.Duration)}</Box>
									<Box variant="small">IP {log.ClientAddr}</Box>
								</SpaceBetween>
							</SpaceBetween>
						),
					},
					{
						id: "time",
						header: "Time",
						sortingField: "time",
						cell: (log) =>
							format(new Date(log.StartUTC), "yyyy-MM-dd HH:mm:ss"),
					},
				]}
			/>
			<Modal
				visible={!!selected}
				onDismiss={() => setSelected(undefined)}
				size="large"
				header={<Header>Request log</Header>}
				footer={
					<Box float="right">
						<SpaceBetween direction="horizontal" size="xs">
							<Button
								iconName="download"
								onClick={() => selected && download(selected)}
							>
								Download JSON
							</Button>
							<Button variant="primary" onClick={() => setSelected(undefined)}>
								Close
							</Button>
						</SpaceBetween>
					</Box>
				}
			>
				<KeyValuePairs
					columns={2}
					items={Object.entries(selected ?? {}).map(([key, value]) => ({
						label: key,
						value: formatValue(key, value),
					}))}
				/>
			</Modal>
		</>
	);
};
