import { format } from "date-fns";
import { Download, Loader2, ScrollText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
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

const EntryDetails = ({ entry }: { entry: AuditEntry }) => {
	const metadata = parseMetadata(entry.metadata);
	return (
		<Dialog>
			<DialogTrigger asChild>
				<Button variant="ghost" size="sm">
					Details
				</Button>
			</DialogTrigger>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>
						{humanize(entry.action)} {humanize(entry.resourceType)}
					</DialogTitle>
					<DialogDescription>
						{format(new Date(entry.createdAt), "PPpp")} by {entry.userEmail}
					</DialogDescription>
				</DialogHeader>
				<dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 text-sm">
					<dt className="text-muted-foreground">Role</dt>
					<dd>{entry.userRole}</dd>
					<dt className="text-muted-foreground">Resource</dt>
					<dd className="break-all">{entry.resourceName || "-"}</dd>
					<dt className="text-muted-foreground">Resource ID</dt>
					<dd className="font-mono break-all">{entry.resourceId || "-"}</dd>
				</dl>
				{metadata && (
					<pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 text-xs">
						{metadata}
					</pre>
				)}
			</DialogContent>
		</Dialog>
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
	const { data, isPending, isFetching } = api.auditLog.all.useQuery(
		{ ...filters, pageIndex, pageSize: PAGE_SIZE },
		{ placeholderData: (previous) => previous },
	);

	const total = data?.total ?? 0;
	const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
	const hasFilters =
		!!filters.search ||
		!!filters.action ||
		!!filters.resourceType ||
		!!fromDate ||
		!!toDate;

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
				toast.warning(
					`Exported the ${result.limit.toLocaleString()} most recent entries. Narrow the filters to export older ones.`,
				);
			} else {
				toast.success(`Exported ${result.count.toLocaleString()} entries`);
			}
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to export audit log",
			);
		} finally {
			setIsExporting(false);
		}
	};

	return (
		<div className="w-full">
			<Card className="h-full bg-sidebar p-1.5 sm:p-2.5 rounded-xl max-w-6xl mx-auto">
				<div className="rounded-xl bg-background shadow-md">
					<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
						<div className="space-y-1.5">
							<CardTitle className="text-xl flex flex-row gap-2">
								<ScrollText className="size-6 text-muted-foreground self-center" />
								Audit Log
							</CardTitle>
							<CardDescription>
								Who changed what in this organization, and when.
							</CardDescription>
						</div>
						<div className="flex flex-wrap items-center gap-2">
							<AuditLogRetention />
							<Button
								variant="outline"
								onClick={handleExport}
								disabled={isExporting || total === 0}
							>
								{isExporting ? (
									<Loader2 className="size-4 animate-spin" />
								) : (
									<Download className="size-4" />
								)}
								Export CSV
							</Button>
						</div>
					</CardHeader>
					<CardContent className="px-3 sm:px-6 space-y-4 py-8 border-t">
						<div className="flex flex-wrap items-center gap-2">
							<Input
								placeholder="Search user, resource name or ID..."
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								className="max-w-xs"
							/>
							<Select value={action} onValueChange={setAction}>
								<SelectTrigger className="w-[150px]">
									<SelectValue placeholder="Action" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value={ALL}>All actions</SelectItem>
									{options?.actions.map((value) => (
										<SelectItem key={value} value={value}>
											{humanize(value)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<Select value={resourceType} onValueChange={setResourceType}>
								<SelectTrigger className="w-[180px]">
									<SelectValue placeholder="Resource" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value={ALL}>All resources</SelectItem>
									{options?.resourceTypes.map((value) => (
										<SelectItem key={value} value={value}>
											{humanize(value)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<Input
								type="date"
								aria-label="From date"
								value={fromDate}
								max={toDate || undefined}
								onChange={(e) => setFromDate(e.target.value)}
								className="w-[150px]"
							/>
							<Input
								type="date"
								aria-label="To date"
								value={toDate}
								min={fromDate || undefined}
								onChange={(e) => setToDate(e.target.value)}
								className="w-[150px]"
							/>
							{hasFilters && (
								<Button variant="ghost" size="sm" onClick={resetFilters}>
									Clear filters
								</Button>
							)}
							{isFetching && !isPending && (
								<Loader2 className="size-4 animate-spin text-muted-foreground" />
							)}
						</div>
						{isPending ? (
							<div className="flex flex-row gap-2 items-center justify-center text-sm text-muted-foreground min-h-[25vh]">
								<span>Loading...</span>
								<Loader2 className="animate-spin size-4" />
							</div>
						) : (
							<>
								<div className="rounded-md border overflow-x-auto">
									<Table>
										<TableHeader>
											<TableRow>
												<TableHead>Time</TableHead>
												<TableHead>User</TableHead>
												<TableHead>Action</TableHead>
												<TableHead>Resource</TableHead>
												<TableHead className="w-[1%]" />
											</TableRow>
										</TableHeader>
										<TableBody>
											{data?.items.length ? (
												data.items.map((entry) => (
													<TableRow key={entry.id}>
														<TableCell className="whitespace-nowrap text-sm">
															{format(new Date(entry.createdAt), "PP p")}
														</TableCell>
														<TableCell>
															<div className="flex flex-col">
																<span className="text-sm">
																	{entry.userEmail}
																</span>
																<span className="text-xs text-muted-foreground">
																	{entry.userRole}
																</span>
															</div>
														</TableCell>
														<TableCell>
															<Badge
																variant={
																	DESTRUCTIVE_ACTIONS.has(entry.action)
																		? "destructive"
																		: "secondary"
																}
															>
																{humanize(entry.action)}
															</Badge>
														</TableCell>
														<TableCell>
															<div className="flex flex-col">
																<span className="text-sm">
																	{humanize(entry.resourceType)}
																</span>
																{entry.resourceName && (
																	<span className="text-xs text-muted-foreground break-all">
																		{entry.resourceName}
																	</span>
																)}
															</div>
														</TableCell>
														<TableCell>
															<EntryDetails entry={entry} />
														</TableCell>
													</TableRow>
												))
											) : (
												<TableRow>
													<TableCell
														colSpan={5}
														className="h-24 text-center text-muted-foreground"
													>
														{hasFilters
															? "No entries match your filters."
															: "No audit entries yet."}
													</TableCell>
												</TableRow>
											)}
										</TableBody>
									</Table>
								</div>
								<div className="flex flex-wrap items-center justify-between gap-4">
									<span className="text-sm text-muted-foreground">
										{total.toLocaleString()} {total === 1 ? "entry" : "entries"}
									</span>
									{pageCount > 1 && (
										<div className="flex items-center gap-4">
											<span className="text-sm text-muted-foreground">
												Page {pageIndex + 1} of {pageCount}
											</span>
											<div className="flex gap-2">
												<Button
													variant="outline"
													size="sm"
													onClick={() => setPageIndex((page) => page - 1)}
													disabled={pageIndex === 0}
												>
													Previous
												</Button>
												<Button
													variant="outline"
													size="sm"
													onClick={() => setPageIndex((page) => page + 1)}
													disabled={pageIndex + 1 >= pageCount}
												>
													Next
												</Button>
											</div>
										</div>
									)}
								</div>
							</>
						)}
					</CardContent>
				</div>
			</Card>
		</div>
	);
};
