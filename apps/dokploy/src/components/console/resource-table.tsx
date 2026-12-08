import {
	type ColumnDef,
	flexRender,
	getCoreRowModel,
	getPaginationRowModel,
	getSortedRowModel,
	type SortingState,
	useReactTable,
} from "@tanstack/react-table";
import {
	ArrowDown,
	ArrowUp,
	ArrowUpDown,
	ChevronLeft,
	ChevronRight,
	Settings2,
} from "lucide-react";
import {
	createContext,
	Fragment,
	type ReactNode,
	useContext,
	useMemo,
	useState,
} from "react";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";
import { PAGE_SIZES, useTablePreferences } from "./table-preferences";

export type ResourceColumn<T> = {
	id: string;
	header: string;
	cell: (item: T) => ReactNode;
	sortValue?: (item: T) => string | number | undefined;
	/** The column that names the row; it is always visible. */
	isRowHeader?: boolean;
	defaultHidden?: boolean;
	className?: string;
};

export type Selection =
	| {
			mode: "single";
			selectedId: string | null;
			onChange: (id: string | null) => void;
	  }
	| {
			mode: "multi";
			selectedIds: string[];
			onChange: (ids: string[]) => void;
	  };

export type Expandable<T> = {
	canExpand: (item: T) => boolean;
	/** Nested rows, built from ResourceChildRow; rendered only while expanded. */
	renderChildren: (item: T) => ReactNode;
	label: (item: T) => string;
};

type ChildLayout = {
	columns: { id: string; isRowHeader?: boolean; className?: string }[];
	selectable: boolean;
};

const ChildLayoutContext = createContext<ChildLayout | null>(null);

const useChildLayout = () => {
	const layout = useContext(ChildLayoutContext);
	if (!layout) {
		throw new Error("Child rows must be rendered inside a ResourceTable.");
	}
	return layout;
};

/**
 * A nested row that lines up with its parent's columns. Cells are keyed by
 * column id; columns without a cell render empty.
 */
export const ResourceChildRow = ({
	cells,
	isLast,
}: {
	cells: Partial<Record<string, ReactNode>>;
	isLast: boolean;
}) => {
	const { columns, selectable } = useChildLayout();
	return (
		<tr className="border-b bg-muted/15 last:border-0 hover:bg-muted/40">
			{selectable && <td />}
			{columns.map((column) =>
				column.isRowHeader ? (
					<th
						key={column.id}
						scope="row"
						className={cn(
							"relative py-2 pr-3 pl-9 text-left font-normal",
							column.className,
						)}
					>
						<TreeLine isLast={isLast} />
						{cells[column.id]}
					</th>
				) : (
					<td
						key={column.id}
						className={cn("px-3 py-2 align-middle", column.className)}
					>
						{cells[column.id]}
					</td>
				),
			)}
		</tr>
	);
};

/** A nested full-width row for loading, empty and error states. */
export const ResourceChildMessage = ({ children }: { children: ReactNode }) => {
	const { columns, selectable } = useChildLayout();
	return (
		<tr className="border-b bg-muted/15 last:border-0">
			{selectable && <td />}
			<td colSpan={columns.length} className="relative py-2 pr-3 pl-9">
				<TreeLine isLast />
				{children}
			</td>
		</tr>
	);
};

// Lines up under the expand chevron of the parent row.
const TreeLine = ({ isLast }: { isLast: boolean }) => (
	<span aria-hidden>
		<span
			className={cn(
				"absolute top-0 left-4 border-l",
				isLast ? "h-1/2" : "bottom-0",
			)}
		/>
		<span className="absolute top-1/2 left-4 w-3 border-t" />
	</span>
);

type Props<T> = {
	/** Keys the saved page size and column choices for this table. */
	tableId: string;
	items: T[];
	columns: ResourceColumn<T>[];
	getRowId: (item: T) => string;
	loading?: boolean;
	selection?: Selection;
	expandable?: Expandable<T>;
	defaultSort?: { columnId: string; desc: boolean };
	filter?: ReactNode;
	empty: ReactNode;
	ariaLabel: string;
};

const isInteractive = (target: EventTarget) =>
	target instanceof Element &&
	!!target.closest("a, button, input, [role=menuitem], [role=checkbox]");

export function ResourceTable<T>({
	tableId,
	items,
	columns,
	getRowId,
	loading,
	selection,
	expandable,
	defaultSort,
	filter,
	empty,
	ariaLabel,
}: Props<T>) {
	const selectable = !!selection;
	const isRowSelected = (id: string) =>
		selection?.mode === "multi"
			? selection.selectedIds.includes(id)
			: selection?.selectedId === id;
	const [preferences, setPreferences] = useTablePreferences(tableId, {
		pageSize: 25,
		hiddenColumns: columns.filter((c) => c.defaultHidden).map((c) => c.id),
	});
	const [sorting, setSorting] = useState<SortingState>(
		defaultSort ? [{ id: defaultSort.columnId, desc: defaultSort.desc }] : [],
	);
	const [pageIndex, setPageIndex] = useState(0);
	const [expandedIds, setExpandedIds] = useState<string[]>([]);
	const toggleExpanded = (id: string) =>
		setExpandedIds((ids) =>
			ids.includes(id) ? ids.filter((e) => e !== id) : [...ids, id],
		);

	const columnDefs = useMemo<ColumnDef<T>[]>(
		() =>
			columns.map((column) => ({
				id: column.id,
				header: column.header,
				accessorFn: column.sortValue,
				enableSorting: !!column.sortValue,
				sortUndefined: "last",
				cell: ({ row }) => column.cell(row.original),
			})),
		[columns],
	);

	const columnVisibility = Object.fromEntries(
		columns.map((c) => [
			c.id,
			c.isRowHeader || !preferences.hiddenColumns.includes(c.id),
		]),
	);

	// Filtering can shrink the list below the page the user was on.
	const pageCount = Math.max(Math.ceil(items.length / preferences.pageSize), 1);
	const currentPage = Math.min(pageIndex, pageCount - 1);

	const table = useReactTable({
		data: items,
		columns: columnDefs,
		getRowId,
		state: {
			sorting,
			columnVisibility,
			pagination: { pageIndex: currentPage, pageSize: preferences.pageSize },
		},
		onSortingChange: setSorting,
		onPaginationChange: (updater) => {
			const next =
				typeof updater === "function"
					? updater({ pageIndex: currentPage, pageSize: preferences.pageSize })
					: updater;
			setPageIndex(next.pageIndex);
		},
		getCoreRowModel: getCoreRowModel(),
		getSortedRowModel: getSortedRowModel(),
		getPaginationRowModel: getPaginationRowModel(),
		autoResetPageIndex: false,
	});

	const visibleColumns = table.getVisibleLeafColumns();
	const childLayout: ChildLayout = {
		selectable,
		columns: visibleColumns.map((column) => {
			const def = columns.find((c) => c.id === column.id);
			return {
				id: column.id,
				isRowHeader: def?.isRowHeader,
				className: def?.className,
			};
		}),
	};
	const colSpan = visibleColumns.length + (selectable ? 1 : 0);
	const rows = table.getRowModel().rows;

	const toggleRow = (id: string) => {
		if (!selection) return;
		if (selection.mode === "single") {
			selection.onChange(selection.selectedId === id ? null : id);
			return;
		}
		selection.onChange(
			selection.selectedIds.includes(id)
				? selection.selectedIds.filter((s) => s !== id)
				: [...selection.selectedIds, id],
		);
	};

	// Select-all covers every row that passes the filters, not just this page,
	// because bulk actions are usually meant for "everything I filtered to".
	const allIds = items.map(getRowId);
	const selectedCount =
		selection?.mode === "multi"
			? allIds.filter((id) => selection.selectedIds.includes(id)).length
			: 0;
	const allSelected = allIds.length > 0 && selectedCount === allIds.length;

	return (
		<div>
			<div className="flex flex-wrap items-center gap-2 px-4 py-3">
				<div className="min-w-0 flex-1">{filter}</div>
				<div className="ml-auto flex items-center gap-1">
					<Pagination
						page={currentPage}
						pageCount={pageCount}
						onPageChange={setPageIndex}
					/>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button
								variant="ghost"
								size="icon-sm"
								className="size-8"
								aria-label="Table preferences"
							>
								<Settings2 />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" className="w-56">
							<DropdownMenuLabel>Page size</DropdownMenuLabel>
							<DropdownMenuRadioGroup
								value={String(preferences.pageSize)}
								onValueChange={(value) => {
									setPreferences({ ...preferences, pageSize: Number(value) });
									setPageIndex(0);
								}}
							>
								{PAGE_SIZES.map((size) => (
									<DropdownMenuRadioItem key={size} value={String(size)}>
										{size} items
									</DropdownMenuRadioItem>
								))}
							</DropdownMenuRadioGroup>
							<DropdownMenuSeparator />
							<DropdownMenuLabel>Columns</DropdownMenuLabel>
							{columns
								.filter((c) => !c.isRowHeader)
								.map((column) => (
									<DropdownMenuCheckboxItem
										key={column.id}
										checked={!preferences.hiddenColumns.includes(column.id)}
										onSelect={(e) => e.preventDefault()}
										onCheckedChange={(checked) =>
											setPreferences({
												...preferences,
												hiddenColumns: checked
													? preferences.hiddenColumns.filter(
															(id) => id !== column.id,
														)
													: [...preferences.hiddenColumns, column.id],
											})
										}
									>
										{column.header}
									</DropdownMenuCheckboxItem>
								))}
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</div>

			<div className="overflow-x-auto border-t">
				<table className="w-full text-sm" aria-label={ariaLabel}>
					<thead className="bg-muted/50">
						<tr className="border-b">
							{selectable && (
								<th className="w-10 px-3">
									{selection?.mode === "multi" ? (
										<input
											type="checkbox"
											checked={allSelected}
											ref={(el) => {
												if (el) {
													el.indeterminate = selectedCount > 0 && !allSelected;
												}
											}}
											onChange={() =>
												selection.onChange(allSelected ? [] : allIds)
											}
											aria-label="Select all rows"
											className="size-4 accent-primary"
										/>
									) : (
										<span className="sr-only">Select</span>
									)}
								</th>
							)}
							{visibleColumns.map((column) => {
								const sorted = column.getIsSorted();
								const def = columns.find((c) => c.id === column.id);
								return (
									<th
										key={column.id}
										scope="col"
										aria-sort={
											sorted === "asc"
												? "ascending"
												: sorted === "desc"
													? "descending"
													: undefined
										}
										className={cn(
											"h-9 whitespace-nowrap px-3 text-left text-xs font-bold text-muted-foreground",
											def?.className,
										)}
									>
										{column.getCanSort() ? (
											<button
												type="button"
												onClick={column.getToggleSortingHandler()}
												className="-mx-1 inline-flex items-center gap-1 rounded-sm px-1 py-0.5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
											>
												{def?.header}
												{sorted === "asc" ? (
													<ArrowUp className="size-3.5" />
												) : sorted === "desc" ? (
													<ArrowDown className="size-3.5" />
												) : (
													<ArrowUpDown className="size-3.5 opacity-50" />
												)}
											</button>
										) : (
											def?.header
										)}
									</th>
								);
							})}
						</tr>
					</thead>
					<ChildLayoutContext.Provider value={childLayout}>
						<tbody>
							{loading &&
								Array.from({ length: 5 }, (_, i) => (
									<tr key={i} className="border-b last:border-0">
										<td colSpan={colSpan} className="px-3 py-2.5">
											<Skeleton className="h-4 w-full max-w-md" />
										</td>
									</tr>
								))}
							{!loading && rows.length === 0 && (
								<tr>
									<td colSpan={colSpan} className="px-4 py-12 text-center">
										{empty}
									</td>
								</tr>
							)}
							{!loading &&
								rows.map((row) => {
									const isSelected = isRowSelected(row.id);
									const canExpand = !!expandable?.canExpand(row.original);
									const isExpanded = canExpand && expandedIds.includes(row.id);
									return (
										<Fragment key={row.id}>
											<tr
												aria-selected={selectable ? isSelected : undefined}
												onClick={(e) => {
													if (selectable && !isInteractive(e.target)) {
														toggleRow(row.id);
													}
												}}
												className={cn(
													"border-b last:border-0 hover:bg-muted/40",
													selectable && "cursor-pointer",
													isSelected && "bg-accent hover:bg-accent",
												)}
											>
												{selectable && (
													<td className="px-3">
														<input
															type={
																selection?.mode === "multi"
																	? "checkbox"
																	: "radio"
															}
															name={`${tableId}-selection`}
															checked={isSelected}
															onChange={() => toggleRow(row.id)}
															aria-label="Select row"
															className="size-4 accent-primary"
														/>
													</td>
												)}
												{row.getVisibleCells().map((cell) => {
													const def = columns.find(
														(c) => c.id === cell.column.id,
													);
													const content = flexRender(
														cell.column.columnDef.cell,
														cell.getContext(),
													);
													return def?.isRowHeader ? (
														<th
															key={cell.id}
															scope="row"
															className={cn(
																"px-3 py-2 text-left font-normal",
																def.className,
															)}
														>
															{expandable ? (
																<div className="flex items-center gap-1">
																	{canExpand ? (
																		<Button
																			variant="ghost"
																			size="icon-sm"
																			className="-ml-1.5 size-6 shrink-0"
																			aria-expanded={isExpanded}
																			aria-label={`${isExpanded ? "Collapse" : "Expand"} ${expandable.label(row.original)}`}
																			onClick={() => toggleExpanded(row.id)}
																		>
																			<ChevronRight
																				className={cn(
																					"transition-transform",
																					isExpanded && "rotate-90",
																				)}
																			/>
																		</Button>
																	) : (
																		// Keeps names aligned with the expandable rows.
																		<span
																			aria-hidden
																			className="-ml-1.5 size-6 shrink-0"
																		/>
																	)}
																	{content}
																</div>
															) : (
																content
															)}
														</th>
													) : (
														<td
															key={cell.id}
															className={cn(
																"px-3 py-2 align-middle",
																def?.className,
															)}
														>
															{content}
														</td>
													);
												})}
											</tr>
											{isExpanded && expandable?.renderChildren(row.original)}
										</Fragment>
									);
								})}
						</tbody>
					</ChildLayoutContext.Provider>
				</table>
			</div>
		</div>
	);
}

const Pagination = ({
	page,
	pageCount,
	onPageChange,
}: {
	page: number;
	pageCount: number;
	onPageChange: (page: number) => void;
}) => {
	const pages = pageWindow(page, pageCount);
	return (
		<nav aria-label="Pagination" className="flex items-center gap-0.5">
			<Button
				variant="ghost"
				size="icon-sm"
				className="size-8"
				disabled={page === 0}
				onClick={() => onPageChange(page - 1)}
				aria-label="Previous page"
			>
				<ChevronLeft />
			</Button>
			{pages.map((p, i) =>
				p === null ? (
					<span key={`gap-${i}`} className="px-1 text-muted-foreground">
						…
					</span>
				) : (
					<Button
						key={p}
						variant="ghost"
						size="icon-sm"
						className={cn("size-8", p === page && "font-bold text-primary")}
						aria-current={p === page ? "page" : undefined}
						onClick={() => onPageChange(p)}
					>
						{p + 1}
					</Button>
				),
			)}
			<Button
				variant="ghost"
				size="icon-sm"
				className="size-8"
				disabled={page >= pageCount - 1}
				onClick={() => onPageChange(page + 1)}
				aria-label="Next page"
			>
				<ChevronRight />
			</Button>
		</nav>
	);
};

const pageWindow = (page: number, count: number): (number | null)[] => {
	if (count <= 7) return Array.from({ length: count }, (_, i) => i);
	const pages = new Set([0, count - 1, page - 1, page, page + 1]);
	const sorted = [...pages]
		.filter((p) => p >= 0 && p < count)
		.sort((a, b) => a - b);
	return sorted.flatMap((p, i) => {
		const previous = sorted[i - 1];
		return previous !== undefined && p - previous > 1 ? [null, p] : [p];
	});
};
