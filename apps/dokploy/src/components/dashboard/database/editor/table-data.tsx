import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import Pagination from "@cloudscape-design/components/pagination";
import PropertyFilter, {
	type PropertyFilterProps,
} from "@cloudscape-design/components/property-filter";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Toggle from "@cloudscape-design/components/toggle";
import { keepPreviousData } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";
import {
	type CellEdit,
	type CellValue,
	DataGrid,
	type GridColumn,
	type GridSort,
} from "./data-grid";
import { scriptError, useEditor } from "./editor-context";
import { PROPERTY_FILTER_STRINGS } from "./property-filter-strings";
import {
	type CatalogTable,
	cleanError,
	columnsOf,
	isEditableKind,
	primaryKeyOf,
	type RowChange,
	type RowKey,
} from "./sql";

type FilterOperator =
	| "="
	| "<>"
	| "<"
	| "<="
	| ">"
	| ">="
	| "contains"
	| "notContains"
	| "startsWith"
	| "isNull"
	| "isNotNull";

const tokenToFilter = (
	token: PropertyFilterProps.Token,
): { column: string; operator: FilterOperator; value?: string } | null => {
	if (!token.propertyKey) return null;
	const value = String(token.value ?? "");
	const isNull = value.trim().toUpperCase() === "NULL";
	const map: Record<string, FilterOperator> = {
		"=": isNull ? "isNull" : "=",
		"!=": isNull ? "isNotNull" : "<>",
		"<": "<",
		"<=": "<=",
		">": ">",
		">=": ">=",
		":": "contains",
		"!:": "notContains",
		"^": "startsWith",
	};
	const operator = map[token.operator];
	return operator ? { column: token.propertyKey, operator, value } : null;
};

const PAGE_SIZES = [50, 100, 250, 500, 1000];

const toCsv = (columns: string[], rows: CellValue[][]) =>
	[columns, ...rows]
		.map((row) =>
			row
				.map((value) => {
					if (value === null || value === undefined) return "";
					return /[",\n\r]/.test(value)
						? `"${value.replaceAll('"', '""')}"`
						: value;
				})
				.join(","),
		)
		.join("\n");

export const download = (name: string, content: string, type: string) => {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const a = document.createElement("a");
	a.href = url;
	a.download = name;
	a.click();
	URL.revokeObjectURL(url);
};

export const TableData = ({ table }: { table: CatalogTable }) => {
	const {
		serviceId,
		dialect,
		database,
		catalog,
		canWrite,
		run,
		refreshCatalog,
		setDirty,
	} = useEditor();
	const ref = { schema: table.schema, name: table.name };
	const catalogColumns = useMemo(
		() => columnsOf(catalog, { schema: table.schema, name: table.name }),
		[catalog, table.schema, table.name],
	);
	const primaryKey = useMemo(
		() => primaryKeyOf(catalog, { schema: table.schema, name: table.name }),
		[catalog, table.schema, table.name],
	);
	const binaryColumns = useMemo(
		() =>
			catalogColumns
				.filter((c) => dialect.isBinaryType(c.type))
				.map((c) => c.name),
		[catalogColumns, dialect],
	);
	// Without a primary key there's nothing to match rows by, except Postgres's
	// ctid. A binary key comes back as hex, so it can't be matched either.
	const keyless =
		primaryKey.length === 0
			? !dialect.canEditWithoutPrimaryKey
			: primaryKey.some((name) => binaryColumns.includes(name));
	const editable = canWrite && isEditableKind(table.kind) && !keyless;
	const useCtid = editable && primaryKey.length === 0;

	const [page, setPage] = useState(1);
	const [pageSize, setPageSize] = useState(100);
	const [sort, setSort] = useState<GridSort>([]);
	const [query, setQuery] = useState<PropertyFilterProps.Query>({
		tokens: [],
		operation: "and",
	});
	const [updates, setUpdates] = useState<Map<number, Map<number, CellValue>>>(
		new Map(),
	);
	const [inserts, setInserts] = useState<CellValue[][]>([]);
	const [deletes, setDeletes] = useState<Set<number>>(new Set());
	const [selectedRows, setSelectedRows] = useState<number[]>([]);
	const [focus, setFocus] = useState<{ row: number; col: number } | null>(null);
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState<string | null>(null);
	const [preview, setPreview] = useState(false);
	const [cellEditor, setCellEditor] = useState<{
		row: number;
		col: number;
		value: string;
		isNull: boolean;
	} | null>(null);

	const filters = query.tokens
		.map(tokenToFilter)
		.filter((f): f is NonNullable<typeof f> => f !== null);

	const rowsQuery = api.databaseEditor.rows.useQuery(
		{
			engine: dialect.engine,
			serviceId,
			database,
			schema: table.schema,
			table: table.name,
			columns: catalogColumns.map((c) => c.name),
			withCtid: useCtid,
			hexColumns: binaryColumns,
			filters,
			match: query.operation === "or" ? "any" : "all",
			sort,
			limit: pageSize,
			offset: (page - 1) * pageSize,
		},
		{
			enabled: catalogColumns.length > 0,
			placeholderData: keepPreviousData,
			refetchOnWindowFocus: false,
		},
	);

	const serverRows = rowsQuery.data?.rows ?? [];
	const existingCount = serverRows.length;
	const changeCount =
		[...updates.values()].reduce(
			(n, cells) => n + (cells.size > 0 ? 1 : 0),
			0,
		) +
		inserts.length +
		deletes.size;
	const dirty = changeCount > 0;

	useEffect(() => {
		setDirty(dirty);
	}, [dirty, setDirty]);
	useEffect(() => () => setDirty(false), [setDirty]);

	const columns: GridColumn[] = useMemo(
		() =>
			catalogColumns.map((c) => ({
				key: c.name,
				name: c.name,
				type: c.type,
				nullable: c.nullable,
				primaryKey: primaryKey.includes(c.name),
				readOnly:
					c.generated === "s" ||
					c.identity === "a" ||
					binaryColumns.includes(c.name),
			})),
		[catalogColumns, primaryKey, binaryColumns],
	);

	const gridRows: CellValue[][] = useMemo(
		() => [
			...serverRows.map((row, r) => {
				const cells = updates.get(r);
				const values = row.slice(0, columns.length) as CellValue[];
				return cells
					? values.map((v, c) => (cells.has(c) ? cells.get(c) : v))
					: values;
			}),
			...inserts,
		],
		[serverRows, updates, inserts, columns.length],
	);

	const discard = () => {
		setUpdates(new Map());
		setInserts([]);
		setDeletes(new Set());
		setSaveError(null);
	};

	const onEdit = (edits: CellEdit[]) => {
		const nextUpdates = new Map(updates);
		const nextInserts = inserts.map((row) => [...row]);
		for (const { row, col, value } of edits) {
			if (row < existingCount) {
				const original = serverRows[row]?.[col];
				const cells = new Map(nextUpdates.get(row) ?? []);
				if (value === original) cells.delete(col);
				else cells.set(col, value);
				nextUpdates.set(row, cells);
			} else {
				const index = row - existingCount;
				while (nextInserts.length <= index) {
					nextInserts.push(columns.map(() => undefined));
				}
				const target = nextInserts[index];
				if (target) target[col] = value;
			}
		}
		setUpdates(nextUpdates);
		setInserts(nextInserts);
	};

	const keyOf = (row: number): RowKey => {
		const values = serverRows[row] ?? [];
		if (useCtid) return { ctid: values[columns.length] ?? null };
		return Object.fromEntries(
			primaryKey.map((name) => [
				name,
				values[columns.findIndex((c) => c.key === name)] ?? null,
			]),
		);
	};

	const buildChanges = (): RowChange[] => {
		const changes: RowChange[] = [];
		for (const row of [...deletes].sort((a, b) => a - b)) {
			changes.push({ kind: "delete", key: keyOf(row) });
		}
		for (const [row, cells] of updates) {
			if (deletes.has(row) || cells.size === 0) continue;
			changes.push({
				kind: "update",
				key: keyOf(row),
				values: Object.fromEntries(
					[...cells].map(([col, value]) => [
						columns[col]?.key ?? "",
						value === undefined ? null : value,
					]),
				),
			});
		}
		for (const row of inserts) {
			changes.push({
				kind: "insert",
				values: Object.fromEntries(
					row.flatMap((value, col) =>
						value === undefined ? [] : [[columns[col]?.key ?? "", value]],
					),
				),
			});
		}
		return changes;
	};

	const save = async () => {
		const { sql, continueOnError } = dialect.changes(ref, buildChanges());
		if (!sql) return;
		setSaving(true);
		setSaveError(null);
		try {
			const result = await run(sql, { continueOnError });
			const failure = scriptError(result);
			if (failure) {
				setSaveError(cleanError(failure));
				return;
			}
			notify("success", {
				header: `Saved ${changeCount} ${changeCount === 1 ? "change" : "changes"} to ${table.name}`,
			});
			discard();
			await Promise.all([rowsQuery.refetch(), refreshCatalog()]);
		} catch (e) {
			setSaveError(e instanceof Error ? e.message : String(e));
		} finally {
			setSaving(false);
		}
	};

	const addRow = () =>
		setInserts((rows) => [...rows, columns.map(() => undefined)]);

	const selectedExisting = selectedRows.filter((r) => r < existingCount);
	const selectedNew = selectedRows.filter((r) => r >= existingCount);
	const allSelectedDeleted =
		selectedExisting.length > 0 &&
		selectedExisting.every((r) => deletes.has(r));

	const toggleDelete = () => {
		const next = new Set(deletes);
		for (const r of selectedExisting) {
			if (allSelectedDeleted) next.delete(r);
			else next.add(r);
		}
		setDeletes(next);
		if (selectedNew.length > 0) {
			const drop = new Set(selectedNew.map((r) => r - existingCount));
			setInserts((rows) => rows.filter((_, i) => !drop.has(i)));
		}
	};

	const duplicate = () => {
		const copies = selectedRows.map((r) =>
			columns.map((column, c) => {
				const meta = catalogColumns[c];
				if (column.readOnly) return undefined;
				if (column.primaryKey && meta?.default) return undefined;
				if (meta?.identity) return undefined;
				return gridRows[r]?.[c];
			}),
		);
		setInserts((rows) => [...rows, ...copies]);
	};

	const openCellEditor = () => {
		if (!focus) return;
		const value = gridRows[focus.row]?.[focus.col];
		setCellEditor({
			...focus,
			value: typeof value === "string" ? value : "",
			isNull: value === null,
		});
	};

	const onSelectedRowsChange = useCallback(
		(rows: number[]) => setSelectedRows(rows),
		[],
	);
	const onFocusChange = useCallback(
		(cell: { row: number; col: number } | null) => setFocus(cell),
		[],
	);

	const total = rowsQuery.data?.total ?? 0;
	const capped = !!rowsQuery.data && total >= rowsQuery.data.countCap;
	const pagesCount = Math.max(1, Math.ceil(total / pageSize));
	const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
	const last = (page - 1) * pageSize + existingCount;
	const focusColumn = focus ? columns[focus.col] : undefined;

	const filteringProperties: PropertyFilterProps.FilteringProperty[] =
		columns.map((c) => ({
			key: c.key,
			propertyLabel: c.name,
			groupValuesLabel: `${c.name} values`,
			operators:
				dialect.numericType.test(c.type ?? "") || /date|time/.test(c.type ?? "")
					? ["=", "!=", "<", "<=", ">", ">=", ":", "!:"]
					: ["=", "!=", ":", "!:", "^", "<", ">"],
		}));

	return (
		<SpaceBetween size="s">
			<Header
				variant="h3"
				counter={
					rowsQuery.data
						? `(${first.toLocaleString()}–${last.toLocaleString()} of ${capped ? `${total.toLocaleString()}+` : total.toLocaleString()})`
						: undefined
				}
				description={
					!canWrite
						? "Read-only: you need permission to change services to edit data."
						: !isEditableKind(table.kind)
							? "Views are read-only."
							: keyless
								? primaryKey.length === 0
									? "Read-only: add a primary key to edit rows."
									: "Read-only: rows can't be matched by a binary primary key."
								: useCtid
									? "This table has no primary key, so rows are matched by their physical location. Add a primary key for safer editing."
									: "Double-click or type to edit. Paste ranges from a spreadsheet. Delete clears to NULL."
				}
				actions={
					<SpaceBetween direction="horizontal" size="xs">
						<Button
							iconName="refresh"
							ariaLabel="Reload rows"
							loading={rowsQuery.isFetching}
							disabled={dirty}
							onClick={() => rowsQuery.refetch()}
						/>
						<ButtonDropdown
							items={[
								{ id: "csv", text: "Export page as CSV" },
								{
									id: "edit",
									text: "Open cell in editor",
									disabled: !focus,
								},
								...(editable
									? [
											{
												id: "duplicate",
												text: "Duplicate selected rows",
												disabled: selectedRows.length === 0,
											},
											{
												id: "null",
												text: "Set cell to NULL",
												disabled:
													!focus ||
													focusColumn?.nullable === false ||
													focusColumn?.readOnly,
											},
											{
												id: "default",
												text: "Set cell to DEFAULT",
												disabled: !focus || focus.row < existingCount,
											},
										]
									: []),
							]}
							onItemClick={({ detail }) => {
								if (detail.id === "csv") {
									download(
										`${table.name}.csv`,
										toCsv(
											columns.map((c) => c.name),
											gridRows,
										),
										"text/csv",
									);
								} else if (detail.id === "edit") openCellEditor();
								else if (detail.id === "duplicate") duplicate();
								else if (detail.id === "null" && focus) {
									onEdit([{ ...focus, value: null }]);
								} else if (detail.id === "default" && focus) {
									onEdit([{ ...focus, value: undefined }]);
								}
							}}
						>
							Actions
						</ButtonDropdown>
						{editable && (
							<>
								<Button iconName="add-plus" onClick={addRow}>
									Add row
								</Button>
								<Button
									iconName={allSelectedDeleted ? "undo" : "remove"}
									disabled={selectedRows.length === 0}
									onClick={toggleDelete}
								>
									{allSelectedDeleted
										? "Restore"
										: `Delete${selectedRows.length > 1 ? ` (${selectedRows.length})` : ""}`}
								</Button>
								<Button disabled={!dirty} onClick={discard}>
									Discard
								</Button>
								<Button disabled={!dirty} onClick={() => setPreview(true)}>
									Preview SQL
								</Button>
								<Button
									variant="primary"
									disabled={!dirty}
									loading={saving}
									onClick={save}
								>
									{dirty
										? `Save ${changeCount} ${changeCount === 1 ? "change" : "changes"}`
										: "Save"}
								</Button>
							</>
						)}
					</SpaceBetween>
				}
			>
				{table.name}
			</Header>

			<PropertyFilter
				query={query}
				onChange={({ detail }) => {
					setQuery(detail);
					setPage(1);
				}}
				filteringProperties={filteringProperties}
				filteringOptions={[]}
				disableFreeTextFiltering
				disabled={dirty}
				expandToViewport
				i18nStrings={{
					...PROPERTY_FILTER_STRINGS,
					filteringPlaceholder:
						"Filter rows, e.g. status = active or email = NULL",
				}}
				countText={
					rowsQuery.data
						? `${total.toLocaleString()}${capped ? "+" : ""} matches`
						: undefined
				}
			/>

			{rowsQuery.error && (
				<Alert type="error" header="Couldn't load rows">
					{rowsQuery.error.message}
				</Alert>
			)}
			{saveError && (
				<Alert
					type="error"
					header="Nothing was saved"
					dismissible
					onDismiss={() => setSaveError(null)}
				>
					<span style={{ whiteSpace: "pre-wrap" }}>{saveError}</span>
				</Alert>
			)}

			<DataGrid
				columns={columns}
				rows={gridRows}
				readOnly={!editable}
				onEdit={editable ? onEdit : undefined}
				rowState={(r) =>
					r >= existingCount ? "new" : deletes.has(r) ? "deleted" : undefined
				}
				isDirty={(r, c) =>
					r < existingCount
						? (updates.get(r)?.has(c) ?? false)
						: inserts[r - existingCount]?.[c] !== undefined
				}
				sort={sort}
				onSortChange={
					dirty
						? undefined
						: (next) => {
								setSort(next);
								setPage(1);
							}
				}
				onSelectedRowsChange={onSelectedRowsChange}
				onFocusChange={onFocusChange}
				rowNumberOffset={(page - 1) * pageSize}
				loading={rowsQuery.isLoading}
				height="calc(100vh - 420px)"
				empty={
					<Box textAlign="center" color="text-body-secondary">
						<b>No rows</b>
						<Box variant="p" color="text-body-secondary">
							{filters.length > 0
								? "No rows match these filters."
								: "This table is empty."}
						</Box>
						{editable && <Button onClick={addRow}>Add row</Button>}
					</Box>
				}
			/>

			<div className="flex flex-wrap items-center justify-between gap-2">
				<Box variant="small" color="text-body-secondary">
					{dirty
						? "Save or discard your changes to change page, sorting or filters."
						: "Click a header to sort, Shift+click to sort by more columns."}
				</Box>
				<div className="flex items-center gap-3">
					<Select
						selectedOption={{
							value: String(pageSize),
							label: `${pageSize} rows`,
						}}
						options={PAGE_SIZES.map((n) => ({
							value: String(n),
							label: `${n} rows`,
						}))}
						disabled={dirty}
						onChange={({ detail }) => {
							setPageSize(Number(detail.selectedOption.value));
							setPage(1);
						}}
					/>
					<Pagination
						currentPageIndex={page}
						pagesCount={pagesCount}
						openEnd={capped}
						disabled={dirty}
						onChange={({ detail }) => setPage(detail.currentPageIndex)}
					/>
				</div>
			</div>

			<Modal
				visible={preview}
				onDismiss={() => setPreview(false)}
				header="SQL that will run on save"
				size="large"
				footer={
					<ModalFooter onCancel={() => setPreview(false)} cancelLabel="Close" />
				}
			>
				<CodeEditor
					language="sql"
					value={preview ? dialect.changes(ref, buildChanges()).sql : ""}
					disabled
					lineWrapping
					wrapperClassName="h-96"
				/>
			</Modal>

			<Modal
				visible={!!cellEditor}
				onDismiss={() => setCellEditor(null)}
				header={
					focusColumn
						? `${focusColumn.name} (${focusColumn.type})`
						: "Edit value"
				}
				size="large"
				footer={
					<ModalFooter
						onCancel={() => setCellEditor(null)}
						primaryLabel={
							editable && !focusColumn?.readOnly ? "Apply" : undefined
						}
						onPrimary={() => {
							if (!cellEditor) return;
							onEdit([
								{
									row: cellEditor.row,
									col: cellEditor.col,
									value: cellEditor.isNull ? null : cellEditor.value,
								},
							]);
							setCellEditor(null);
						}}
					/>
				}
			>
				{cellEditor && (
					<SpaceBetween size="m">
						{editable && focusColumn?.nullable !== false && (
							<Toggle
								checked={cellEditor.isNull}
								onChange={({ detail }) =>
									setCellEditor({ ...cellEditor, isNull: detail.checked })
								}
							>
								NULL
							</Toggle>
						)}
						<FormField stretch>
							<CodeEditor
								language={
									/json/.test(focusColumn?.type ?? "") ? "json" : "properties"
								}
								value={cellEditor.value}
								disabled={
									!editable || focusColumn?.readOnly || cellEditor.isNull
								}
								onChange={(value) => setCellEditor({ ...cellEditor, value })}
								lineWrapping
								wrapperClassName="h-96"
							/>
						</FormField>
					</SpaceBetween>
				)}
			</Modal>
		</SpaceBetween>
	);
};
