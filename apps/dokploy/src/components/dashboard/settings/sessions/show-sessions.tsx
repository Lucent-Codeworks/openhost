import { useCollection } from "@cloudscape-design/collection-hooks";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { format } from "date-fns";
import { useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

type SessionRow = {
	id: string;
	userId: string;
	email: string;
	firstName: string | null;
	lastName: string | null;
	ipAddress: string | null;
	userAgent: string | null;
	createdAt: Date;
	expiresAt: Date;
	isCurrent: boolean;
};

type StatusFilter = "all" | "active" | "expired";

const isExpired = (row: SessionRow) => new Date(row.expiresAt) <= new Date();
const deviceOf = (row: SessionRow) =>
	row.userAgent ? parseUserAgent(row.userAgent) : "";
const nameOf = (row: SessionRow) =>
	[row.firstName, row.lastName].filter(Boolean).join(" ");

const by =
	<T,>(value: (row: SessionRow) => T) =>
	(a: SessionRow, b: SessionRow) => {
		const x = value(a);
		const y = value(b);
		return x < y ? -1 : x > y ? 1 : 0;
	};

const COLUMNS: TableProps.ColumnDefinition<SessionRow>[] = [
	{
		id: "user",
		header: "User",
		isRowHeader: true,
		sortingComparator: by((row) => `${nameOf(row)} ${row.email}`.toLowerCase()),
		cell: (row) => (
			<SpaceBetween direction="horizontal" size="xs" alignItems="center">
				<Box variant="span">
					{nameOf(row)}{" "}
					<Box variant="span" color="text-body-secondary">
						({row.email})
					</Box>
				</Box>
				{row.isCurrent && <Badge color="blue">Current</Badge>}
			</SpaceBetween>
		),
	},
	{
		id: "ipAddress",
		header: "IP address",
		sortingComparator: by((row) => row.ipAddress ?? ""),
		cell: (row) =>
			row.ipAddress ? <Box variant="code">{row.ipAddress}</Box> : "-",
	},
	{
		id: "device",
		header: "Device",
		maxWidth: 240,
		sortingComparator: by(deviceOf),
		cell: (row) => deviceOf(row) || "-",
	},
	{
		id: "status",
		header: "Status",
		sortingComparator: by((row) => (isExpired(row) ? 1 : 0)),
		cell: (row) =>
			isExpired(row) ? (
				<StatusIndicator type="stopped">Expired</StatusIndicator>
			) : (
				<StatusIndicator type="success">Active</StatusIndicator>
			),
	},
	{
		id: "createdAt",
		header: "Active since",
		sortingComparator: by((row) => new Date(row.createdAt).getTime()),
		cell: (row) => format(new Date(row.createdAt), "MMM d, HH:mm"),
	},
	{
		id: "expiresAt",
		header: "Expires",
		sortingComparator: by((row) => new Date(row.expiresAt).getTime()),
		cell: (row) => format(new Date(row.expiresAt), "MMM d, HH:mm"),
	},
];

const STATUS_OPTIONS = [
	{ value: "all", label: "All statuses" },
	{ value: "active", label: "Active" },
	{ value: "expired", label: "Expired" },
];

export const ShowSessions = () => {
	const { data: auth } = api.user.get.useQuery();
	const isOwner = auth?.role === "owner";
	const {
		data: sessions,
		isPending,
		isFetching,
		refetch,
	} = api.user.listSessions.useQuery();
	const { mutateAsync: revoke } = api.user.revokeSession.useMutation();
	const { data: members } = api.user.all.useQuery(undefined, {
		enabled: isOwner,
	});

	const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
	const [userFilter, setUserFilter] = useState("all");
	const [globalFilter, setGlobalFilter] = useState("");
	const [revoking, setRevoking] = useState<SessionRow | null>(null);

	const handleRevoke = async (session: SessionRow) => {
		try {
			await revoke({ sessionId: session.id });
			notify("success", { header: "Revoked the session" });
			refetch();
		} catch (err) {
			notify("error", {
				header: "Couldn't revoke the session",
				content: err instanceof Error ? err.message : undefined,
			});
		}
	};

	const filteredData = useMemo(() => {
		let list: SessionRow[] = sessions ?? [];

		if (statusFilter !== "all") {
			list = list.filter((s) =>
				statusFilter === "expired" ? isExpired(s) : !isExpired(s),
			);
		}

		if (isOwner && userFilter !== "all") {
			list = list.filter((s) => s.userId === userFilter);
		}

		if (globalFilter.trim()) {
			const query = globalFilter.toLowerCase();
			list = list.filter((s) =>
				[s.ipAddress, s.userAgent ? parseUserAgent(s.userAgent) : null]
					.filter(Boolean)
					.some((field) => field?.toLowerCase().includes(query)),
			);
		}

		return list;
	}, [sessions, statusFilter, userFilter, isOwner, globalFilter]);

	const total = sessions?.length ?? 0;
	const hasFilters =
		statusFilter !== "all" ||
		(isOwner && userFilter !== "all") ||
		!!globalFilter.trim();

	const clearFilters = () => {
		setStatusFilter("all");
		setUserFilter("all");
		setGlobalFilter("");
	};

	const { items, collectionProps, paginationProps } = useCollection(
		filteredData,
		{
			sorting: {
				defaultState: {
					sortingColumn: COLUMNS.find((c) => c.id === "createdAt")!,
					isDescending: true,
				},
			},
			pagination: { pageSize: 10 },
			selection: { trackBy: "id", keepSelection: false },
		},
	);
	const selected = collectionProps.selectedItems?.[0] ?? null;

	const userOptions = [
		{ value: "all", label: "All users" },
		...(members ?? []).map((m) => ({
			value: m.user.id,
			label: `${m.user.firstName} ${m.user.lastName}`.trim() || m.user.email,
			description: m.user.email,
		})),
	];

	return (
		<>
			<Table
				{...collectionProps}
				variant="full-page"
				stickyHeader
				resizableColumns
				trackBy="id"
				selectionType="single"
				ariaLabels={{
					selectionGroupLabel: "Session selection",
					itemSelectionLabel: (_, row) =>
						`Select session for ${row.email} from ${row.ipAddress ?? "unknown IP"}`,
				}}
				items={items}
				loading={isPending}
				loadingText="Loading sessions"
				columnDefinitions={COLUMNS}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={
							isPending
								? undefined
								: hasFilters
									? `(${filteredData.length}/${total})`
									: `(${total})`
						}
						description={
							isOwner
								? "Manage active sessions across your organization. Revoke a session to sign it out."
								: "Manage your active sessions. Revoke a session to sign it out."
						}
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh sessions"
									loading={isFetching && !isPending}
									onClick={() => void refetch()}
								/>
								<ButtonDropdown
									disabled={!selected}
									items={[
										{
											id: "revoke",
											text: "Revoke session",
											disabled: !!selected?.isCurrent,
											disabledReason: "You can't revoke your current session.",
										},
									]}
									onItemClick={() => setRevoking(selected)}
								>
									Actions
								</ButtonDropdown>
							</SpaceBetween>
						}
					>
						Sessions
					</Header>
				}
				filter={
					<div className="flex flex-wrap items-start gap-2">
						<div className="min-w-60 flex-1">
							<TextFilter
								filteringText={globalFilter}
								onChange={({ detail }) => setGlobalFilter(detail.filteringText)}
								filteringPlaceholder="Find sessions by IP address or device"
								filteringAriaLabel="Find sessions"
								countText={
									hasFilters
										? `${filteredData.length} ${filteredData.length === 1 ? "match" : "matches"}`
										: undefined
								}
							/>
						</div>
						<div className="w-44">
							<Select
								selectedOption={
									STATUS_OPTIONS.find((o) => o.value === statusFilter) ?? null
								}
								onChange={({ detail }) =>
									setStatusFilter(
										(detail.selectedOption.value ?? "all") as StatusFilter,
									)
								}
								options={STATUS_OPTIONS}
								ariaLabel="Filter by status"
							/>
						</div>
						{isOwner && (
							<div className="w-60">
								<Select
									selectedOption={
										userOptions.find((o) => o.value === userFilter) ?? null
									}
									onChange={({ detail }) =>
										setUserFilter(detail.selectedOption.value ?? "all")
									}
									options={userOptions}
									filteringType="auto"
									ariaLabel="Filter by user"
								/>
							</div>
						)}
					</div>
				}
				pagination={<Pagination {...paginationProps} />}
				empty={
					total === 0 ? (
						<Box textAlign="center" color="inherit">
							<b>No sessions</b>
							<Box variant="p" color="inherit">
								There are no sessions to show.
							</Box>
						</Box>
					) : (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No matches</b>
								<Box variant="p" color="inherit">
									No sessions match the current filters.
								</Box>
								<Button onClick={clearFilters}>Clear filters</Button>
							</SpaceBetween>
						</Box>
					)
				}
			/>
			<DialogAction
				open={!!revoking}
				onOpenChange={(open) => !open && setRevoking(null)}
				title="Revoke session"
				confirmLabel="Revoke"
				description={
					revoking
						? `Sign out ${nameOf(revoking) || revoking.email} (${revoking.email}) from this session?`
						: undefined
				}
				onClick={async () => {
					if (revoking) await handleRevoke(revoking);
				}}
			/>
		</>
	);
};

function parseUserAgent(ua: string): string {
	if (ua.includes("Chrome/") && !ua.includes("Edg/")) return "Chrome";
	if (ua.includes("Edg/")) return "Edge";
	if (ua.includes("Firefox/")) return "Firefox";
	if (ua.includes("Safari/") && !ua.includes("Chrome/")) return "Safari";
	if (ua.includes("curl/") || ua.includes("wget/")) return "CLI";
	return ua.slice(0, 40) + (ua.length > 40 ? "..." : "");
}
