import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import DatePicker from "@cloudscape-design/components/date-picker";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { format } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api, type RouterInputs, type RouterOutputs } from "~/utils/api";
import { useDebounce } from "~/utils/hooks/use-debounce";
import { AuditLogRetention } from "./audit-log-retention";

type AuditFilters = RouterInputs["auditLog"]["export"];
type AuditEntry = RouterOutputs["auditLog"]["all"]["items"][number];

const PAGE_SIZE = 25;
const ALL = "all";

const humanize = (value: string) => {
	const words = value.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
	return words.charAt(0).toUpperCase() + words.slice(1);
};

const DESTRUCTIVE_ACTIONS = new Set(["delete", "stop", "cancel"]);

const parseMetadata = (metadata: string | null) => {
	if (!metadata) return null;
	try {
		return JSON.stringify(JSON.parse(metadata), null, 2);
	} catch {
		return metadata;
	}
};

const startOfDay = (value: string) =>
	value ? new Date(`${value}T00:00:00`) : undefined;
const endOfDay = (value: string) =>
	value ? new Date(`${value}T23:59:59.999`) : undefined;

const toIsoDate = (date: Date) => format(date, "yyyy-MM-dd");

const COLUMNS: TableProps.ColumnDefinition<AuditEntry>[] = [
	{
		id: "time",
		header: "Time",
		cell: (entry) => format(new Date(entry.createdAt), "PP p"),
	},
	{
		id: "user",
		header: "User",
		isRowHeader: true,
		cell: (entry) => (
			<div>
				<Box variant="span">{entry.userEmail}</Box>
				<Box variant="small" color="text-body-secondary" display="block">
					{entry.userRole}
				</Box>
			</div>
		),
	},
	{
		id: "action",
		header: "Action",
		cell: (entry) => (
			<Badge color={DESTRUCTIVE_ACTIONS.has(entry.action) ? "red" : "grey"}>
				{humanize(entry.action)}
			</Badge>
		),
	},
	{
		id: "resource",
		header: "Resource",
		cell: (entry) => (
			<div className="min-w-0">
				<Box variant="span">{humanize(entry.resourceType)}</Box>
				{entry.resourceName && (
					<Box variant="small" color="text-body-secondary" display="block">
						<span className="break-all">{entry.resourceName}</span>
					</Box>
				)}
			</div>
		),
	},
];

const EntryDetails = ({
	entry,
	onDismiss,
}: {
	entry: AuditEntry | null;
	onDismiss: () => void;
}) => {
	const metadata = entry ? parseMetadata(entry.metadata) : null;
	return (
		<Modal
			visible={!!entry}
			onDismiss={onDismiss}
			size="large"
			header={
				entry && (
					<Header
						description={`${format(new Date(entry.createdAt), "PPpp")} by ${entry.userEmail}`}
					>
						{humanize(entry.action)} {humanize(entry.resourceType).toLowerCase()}
					</Header>
				)
			}
			footer={<ModalFooter onCancel={onDismiss} cancelLabel="Close" />}
		>
			{entry && (
				<SpaceBetween size="l">
					<KeyValuePairs
						columns={3}
						items={[
							{ label: "Role", value: entry.userRole },
							{ label: "Resource", value: entry.resourceName || "-" },
							{
								label: "Resource ID",
								value: entry.resourceId ? (
									<Box variant="code">
										<span className="break-all">{entry.resourceId}</span>
									</Box>
								) : (
									"-"
								),
							},
						]}
					/>
					{metadata && (
						<div className="max-h-80 overflow-auto">
							<Box variant="pre" fontSize="body-s">
								{metadata}
							</Box>
						</div>
					)}
				</SpaceBetween>
			)}
		</Modal>
	);
};

export const ShowAuditLogs = () => {
	const utils = api.useUtils();
	const [search, setSearch] = useState("");
	const [action, setAction] = useState(ALL);
	const [resourceType, setResourceType] = useState(ALL);
	const [fromDate, setFromDate] = useState("");
	const [toDate, setToDate] = useState("");
	const [pageIndex, setPageIndex] = useState(0);
	const [isExporting, setIsExporting] = useState(false);
	const [selected, setSelected] = useState<AuditEntry[]>([]);
	const [details, setDetails] = useState<AuditEntry | null>(null);
	const debouncedSearch = useDebounce(search, 300);

	const filters = useMemo<AuditFilters>(
		() => ({
			search: debouncedSearch.trim() || undefined,
			action: action === ALL ? undefined : (action as AuditFilters["action"]),
			resourceType:
				resourceType === ALL
					? undefined
					: (resourceType as AuditFilters["resourceType"]),
			from: startOfDay(fromDate),
			to: endOfDay(toDate),
		}),
		[debouncedSearch, action, resourceType, fromDate, toDate],
	);

	useEffect(() => {
		setPageIndex(0);
	}, [filters]);

	const { data: options } = api.auditLog.filterOptions.useQuery();
	const { data, isPending, isFetching, refetch } = api.auditLog.all.useQuery(
		{ ...filters, pageIndex, pageSize: PAGE_SIZE },
		{ placeholderData: (previous) => previous },
	);

	useEffect(() => {
		setSelected([]);
	}, [data]);

	const total = data?.total ?? 0;
	const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
	const hasFilters =
		!!filters.search ||
		!!filters.action ||
		!!filters.resourceType ||
		!!fromDate ||
		!!toDate;

	const actionOptions = [
		{ value: ALL, label: "All actions" },
		...(options?.actions ?? []).map((value) => ({
			value,
			label: humanize(value),
		})),
	];
	const resourceOptions = [
		{ value: ALL, label: "All resources" },
		...(options?.resourceTypes ?? []).map((value) => ({
			value,
			label: humanize(value),
		})),
	];

	const resetFilters = () => {
		setSearch("");
		setAction(ALL);
		setResourceType(ALL);
		setFromDate("");
		setToDate("");
	};

	const handleExport = async () => {
		setIsExporting(true);
		try {
			const result = await utils.auditLog.export.fetch(filters);
			const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
			const url = URL.createObjectURL(blob);
			const link = document.createElement("a");
			link.href = url;
			link.download = `audit-log-${format(new Date(), "yyyy-MM-dd-HHmm")}.csv`;
			link.click();
			URL.revokeObjectURL(url);
			if (result.count >= result.limit) {
				notify("warning", {
					header: `Exported the ${result.limit.toLocaleString()} most recent entries`,
					content: "Narrow the filters to export older ones.",
				});
			} else {
				notify("success", {
					header: `Exported ${result.count.toLocaleString()} entries`,
				});
			}
		} catch (err) {
			notify("error", {
				header: "Couldn't export the audit log",
				content: err instanceof Error ? err.message : undefined,
			});
		} finally {
			setIsExporting(false);
		}
	};

	return (
		<>
			<Table
				variant="full-page"
				stickyHeader
				resizableColumns
				trackBy="id"
				selectionType="single"
				selectedItems={selected}
				onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
				ariaLabels={{
					selectionGroupLabel: "Audit entry selection",
					itemSelectionLabel: (_, entry) =>
						`Select ${humanize(entry.action).toLowerCase()} ${entry.resourceType} by ${entry.userEmail}`,
				}}
				items={data?.items ?? []}
				loading={isPending}
				loadingText="Loading audit log"
				columnDefinitions={COLUMNS}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={isPending ? undefined : `(${total.toLocaleString()})`}
						description="Who changed what in this organization, and when."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh audit log"
									loading={isFetching && !isPending}
									onClick={() => void refetch()}
								/>
								<ButtonDropdown
									disabled={selected.length === 0}
									items={[{ id: "details", text: "View details" }]}
									onItemClick={() => setDetails(selected[0] ?? null)}
								>
									Actions
								</ButtonDropdown>
								<AuditLogRetention />
								<Button
									iconName="download"
									loading={isExporting}
									disabled={total === 0}
									onClick={() => void handleExport()}
								>
									Export CSV
								</Button>
							</SpaceBetween>
						}
					>
						Audit log
					</Header>
				}
				filter={
					<div className="flex flex-wrap items-start gap-2">
						<div className="min-w-60 flex-1">
							<TextFilter
								filteringText={search}
								onChange={({ detail }) => setSearch(detail.filteringText)}
								filteringPlaceholder="Find by user, resource name or ID"
								filteringAriaLabel="Find audit entries"
							/>
						</div>
						<div className="w-44">
							<Select
								selectedOption={
									actionOptions.find((o) => o.value === action) ?? null
								}
								onChange={({ detail }) =>
									setAction(detail.selectedOption.value ?? ALL)
								}
								options={actionOptions}
								ariaLabel="Filter by action"
							/>
						</div>
						<div className="w-52">
							<Select
								selectedOption={
									resourceOptions.find((o) => o.value === resourceType) ??
									null
								}
								onChange={({ detail }) =>
									setResourceType(detail.selectedOption.value ?? ALL)
								}
								options={resourceOptions}
								filteringType="auto"
								ariaLabel="Filter by resource"
							/>
						</div>
						<div className="w-44">
							<DatePicker
								value={fromDate}
								onChange={({ detail }) => setFromDate(detail.value)}
								isDateEnabled={(date) => !toDate || toIsoDate(date) <= toDate}
								placeholder="From YYYY/MM/DD"
								ariaLabel="From date"
								openCalendarAriaLabel={(selectedDate) =>
									`Choose from date${selectedDate ? `, selected date is ${selectedDate}` : ""}`
								}
							/>
						</div>
						<div className="w-44">
							<DatePicker
								value={toDate}
								onChange={({ detail }) => setToDate(detail.value)}
								isDateEnabled={(date) =>
									!fromDate || toIsoDate(date) >= fromDate
								}
								placeholder="To YYYY/MM/DD"
								ariaLabel="To date"
								openCalendarAriaLabel={(selectedDate) =>
									`Choose to date${selectedDate ? `, selected date is ${selectedDate}` : ""}`
								}
							/>
						</div>
						{hasFilters && (
							<Button onClick={resetFilters}>Clear filters</Button>
						)}
					</div>
				}
				pagination={
					<Pagination
						currentPageIndex={pageIndex + 1}
						pagesCount={pageCount}
						disabled={isFetching}
						onChange={({ detail }) =>
							setPageIndex(detail.currentPageIndex - 1)
						}
					/>
				}
				empty={
					hasFilters ? (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No matches</b>
								<Box variant="p" color="inherit">
									No entries match the current filters.
								</Box>
								<Button onClick={resetFilters}>Clear filters</Button>
							</SpaceBetween>
						</Box>
					) : (
						<Box textAlign="center" color="inherit">
							<b>No audit entries</b>
							<Box variant="p" color="inherit">
								Changes made in this organization will appear here.
							</Box>
						</Box>
					)
				}
			/>
			<EntryDetails entry={details} onDismiss={() => setDetails(null)} />
		</>
	);
};
