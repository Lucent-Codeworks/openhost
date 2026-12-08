import CollectionPreferences from "@cloudscape-design/components/collection-preferences";
import Pagination from "@cloudscape-design/components/pagination";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import { type ReactNode, useMemo, useState } from "react";
import { PAGE_SIZES, useTablePreferences } from "./table-preferences";

export type ResourceColumn<T> = {
	id: string;
	header: string;
	cell: (item: T) => ReactNode;
	sortValue?: (item: T) => string | number | undefined;
	/** The column that names the row; it is always visible. */
	isRowHeader?: boolean;
	defaultHidden?: boolean;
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

type Props<T> = {
	/** Keys the saved page size and column choices for this table. */
	tableId: string;
	items: T[];
	columns: ResourceColumn<T>[];
	getRowId: (item: T) => string;
	loading?: boolean;
	selection?: Selection;
	defaultSort?: { columnId: string; desc: boolean };
	filter?: ReactNode;
	empty: ReactNode;
	ariaLabel: string;
	/** "container" when the table is the section itself, with its own header. */
	variant?: TableProps.Variant;
	header?: ReactNode;
	/** Child rows, such as a compose service's containers; they aren't sorted or paged. */
	expandableRows?: TableProps.ExpandableRows<T>;
	isItemDisabled?: (item: T) => boolean;
};

const compare = (
	a: string | number | undefined,
	b: string | number | undefined,
) => {
	// Rows without a value sort last in either direction.
	if (a === undefined) return b === undefined ? 0 : 1;
	if (b === undefined) return -1;
	if (typeof a === "number" && typeof b === "number") return a - b;
	return String(a).localeCompare(String(b), undefined, { numeric: true });
};

/** A paginated, sortable Cloudscape table with saved page size and columns. */
export function ResourceTable<T>({
	tableId,
	items,
	columns,
	getRowId,
	loading,
	selection,
	defaultSort,
	filter,
	empty,
	ariaLabel,
	variant = "embedded",
	header,
	expandableRows,
	isItemDisabled,
}: Props<T>) {
	const [preferences, setPreferences] = useTablePreferences(tableId, {
		pageSize: 25,
		hiddenColumns: columns.filter((c) => c.defaultHidden).map((c) => c.id),
	});
	const [sort, setSort] = useState(defaultSort);
	const [pageIndex, setPageIndex] = useState(1);

	const sorted = useMemo(() => {
		const column = columns.find((c) => c.id === sort?.columnId);
		if (!column?.sortValue) return items;
		const value = column.sortValue;
		const direction = sort?.desc ? -1 : 1;
		return [...items].sort((a, b) => {
			const result = compare(value(a), value(b));
			// Keep missing values last even when descending.
			return value(a) === undefined || value(b) === undefined
				? result
				: result * direction;
		});
	}, [items, columns, sort]);

	// Filtering can shrink the list below the page the user was on.
	const pagesCount = Math.max(
		Math.ceil(sorted.length / preferences.pageSize),
		1,
	);
	const currentPage = Math.min(pageIndex, pagesCount);
	const pageItems = sorted.slice(
		(currentPage - 1) * preferences.pageSize,
		currentPage * preferences.pageSize,
	);

	const byId = new Map(items.map((item) => [getRowId(item), item]));
	const selectedItems =
		selection?.mode === "multi"
			? selection.selectedIds.flatMap((id) => {
					const item = byId.get(id);
					return item ? [item] : [];
				})
			: selection?.selectedId && byId.get(selection.selectedId)
				? [byId.get(selection.selectedId) as T]
				: [];

	const columnDefinitions: TableProps.ColumnDefinition<T>[] = columns.map(
		(column) => ({
			id: column.id,
			header: column.header,
			cell: column.cell,
			sortingField: column.sortValue ? column.id : undefined,
			isRowHeader: column.isRowHeader,
		}),
	);
	const sortingColumn = columnDefinitions.find((c) => c.id === sort?.columnId);

	return (
		<Table
			variant={variant}
			header={header}
			ariaLabels={{
				tableLabel: ariaLabel,
				selectionGroupLabel: "Row selection",
				allItemsSelectionLabel: () => "Select all rows",
				itemSelectionLabel: (_, item) => `Select ${getRowId(item)}`,
			}}
			items={pageItems}
			trackBy={getRowId}
			loading={loading}
			loadingText="Loading"
			columnDefinitions={columnDefinitions}
			columnDisplay={columns.map((c) => ({
				id: c.id,
				visible: !!c.isRowHeader || !preferences.hiddenColumns.includes(c.id),
			}))}
			sortingColumn={sortingColumn}
			sortingDescending={sort?.desc}
			onSortingChange={({ detail }) =>
				setSort({
					columnId: detail.sortingColumn.sortingField ?? "",
					desc: !!detail.isDescending,
				})
			}
			selectionType={selection ? selection.mode : undefined}
			selectedItems={selectedItems}
			onSelectionChange={({ detail }) => {
				if (!selection) return;
				const ids = detail.selectedItems.map(getRowId);
				if (selection.mode === "single") selection.onChange(ids[0] ?? null);
				else selection.onChange(ids);
			}}
			expandableRows={expandableRows}
			isItemDisabled={isItemDisabled}
			filter={filter}
			empty={empty}
			pagination={
				<Pagination
					currentPageIndex={currentPage}
					pagesCount={pagesCount}
					onChange={({ detail }) => setPageIndex(detail.currentPageIndex)}
				/>
			}
			preferences={
				<CollectionPreferences
					title="Preferences"
					confirmLabel="Confirm"
					cancelLabel="Cancel"
					preferences={{
						pageSize: preferences.pageSize,
						contentDisplay: columns.map((c) => ({
							id: c.id,
							visible:
								!!c.isRowHeader || !preferences.hiddenColumns.includes(c.id),
						})),
					}}
					pageSizePreference={{
						title: "Page size",
						options: PAGE_SIZES.map((size) => ({
							value: size,
							label: `${size} items`,
						})),
					}}
					contentDisplayPreference={{
						title: "Columns",
						options: columns.map((c) => ({
							id: c.id,
							label: c.header,
							alwaysVisible: !!c.isRowHeader,
						})),
					}}
					onConfirm={({ detail }) => {
						setPreferences({
							pageSize: detail.pageSize ?? preferences.pageSize,
							hiddenColumns: (detail.contentDisplay ?? [])
								.filter((c) => !c.visible)
								.map((c) => c.id),
						});
						setPageIndex(1);
					}}
				/>
			}
		/>
	);
}
