import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { keepPreviousData } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import {
	type CellEdit,
	type CellValue,
	DataGrid,
	type GridColumn,
	type GridSort,
} from "~/components/dashboard/database/editor/data-grid";
import { download } from "~/components/dashboard/database/editor/table-data";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";
import {
	type CollectionRef,
	cellLiteral,
	cellToEjson,
	changesToShell,
	collectionExpr,
	documentLiteral,
	EDITABLE_TYPES,
	isCompound,
	type MongoCell,
	type MongoCellType,
	type MongoChange,
	type MongoCollection,
	TYPE_LABEL,
	valueProblem,
} from "./mongo-code";
import { useMongoEditor } from "./mongo-context";
import { RunScriptModal } from "./run-script-modal";

const PAGE_SIZES = [25, 50, 100, 250, 500];
const EDITABLE_FIELD = /^[^$.][^.]*$/;

/** A pending change to one field: a new value, or removing the field. */
type FieldEdit = MongoCell | "unset";

const shown = (cell: MongoCell | null | undefined): CellValue =>
	!cell ? undefined : cell.t === "null" ? null : (cell.v ?? "");

const sameCell = (a: MongoCell | null, b: MongoCell) =>
	!!a && a.t === b.t && (a.v ?? "") === (b.v ?? "");

/** Relaxed Extended JSON for export, so the file can be imported again. */
const relaxed = (cell: MongoCell): unknown => {
	const v = cell.v ?? "";
	switch (cell.t) {
		case "string":
			return v;
		case "int":
		case "double":
			return Number(v);
		case "long":
			return { $numberLong: v };
		case "decimal":
			return { $numberDecimal: v };
		case "bool":
			return v === "true";
		case "date":
			return { $date: v };
		case "objectId":
			return { $oid: v };
		case "null":
			return null;
	}
	try {
		return JSON.parse(v);
	} catch {
		return v;
	}
};

const csvValue = (value: CellValue) =>
	value === null || value === undefined
		? ""
		: /[",\n\r]/.test(value)
			? `"${value.replaceAll('"', '""')}"`
			: value;

type CellEditor = {
	row: number;
	field: string;
	type: MongoCellType;
	value: string;
};

export const CollectionDocuments = ({
	collection,
}: {
	collection: MongoCollection;
}) => {
	const { mongoId, database, canWrite, refreshCatalog, setDirty } =
		useMongoEditor();
	const ref: CollectionRef = {
		database: collection.database,
		name: collection.name,
	};
	const editable = canWrite && collection.type !== "view";

	const [page, setPage] = useState(1);
	const [pageSize, setPageSize] = useState(50);
	const [sort, setSort] = useState<GridSort>([]);
	const [filterDraft, setFilterDraft] = useState("");
	const [filter, setFilter] = useState("");
	const [extraFields, setExtraFields] = useState<string[]>([]);
	const [updates, setUpdates] = useState<Map<number, Map<string, FieldEdit>>>(
		new Map(),
	);
	const [inserts, setInserts] = useState<Map<string, MongoCell>[]>([]);
	const [deletes, setDeletes] = useState<Set<number>>(new Set());
	const [selectedRows, setSelectedRows] = useState<number[]>([]);
	const [focus, setFocus] = useState<{ row: number; col: number } | null>(null);
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState<string | null>(null);
	const [preview, setPreview] = useState(false);
	const [cellEditor, setCellEditor] = useState<CellEditor | null>(null);
	const [addField, setAddField] = useState<{
		name: string;
		error: string | null;
	} | null>(null);
	const [script, setScript] = useState<{
		header: string;
		confirmLabel: string;
		successMessage: string;
		script: string;
	} | null>(null);

	const documents = api.mongoEditor.documents.useQuery(
		{
			mongoId,
			database,
			collectionDatabase: collection.database,
			collection: collection.name,
			filter,
			sort: sort.map((s) => ({ field: s.column, direction: s.direction })),
			limit: pageSize,
			offset: (page - 1) * pageSize,
		},
		{ placeholderData: keepPreviousData, refetchOnWindowFocus: false },
	);
	const apply = api.mongoEditor.applyChanges.useMutation();

	const serverRows = documents.data?.rows ?? [];
	const existingCount = serverRows.length;

	const fields = useMemo(() => {
		const list = (documents.data?.columns ?? []).map((c) => ({
			name: c.name,
			type: c.type,
		}));
		for (const name of extraFields) {
			if (!list.some((f) => f.name === name)) {
				list.push({ name, type: "string" });
			}
		}
		return list;
	}, [documents.data?.columns, extraFields]);

	const serverIndex = useMemo(
		() => new Map((documents.data?.columns ?? []).map((c, i) => [c.name, i])),
		[documents.data?.columns],
	);
	const original = (row: number, field: string): MongoCell | null => {
		const i = serverIndex.get(field);
		return i === undefined ? null : (serverRows[row]?.[i] ?? null);
	};

	const changeCount =
		[...updates.values()].reduce(
			(n, edits) => n + (edits.size > 0 ? 1 : 0),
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
			fields.map((f) => ({
				key: f.name,
				name: f.name,
				type: TYPE_LABEL[f.type],
				primaryKey: f.name === "_id",
				readOnly: f.name === "_id" || !EDITABLE_FIELD.test(f.name),
			})),
		[fields],
	);

	const gridRows: CellValue[][] = useMemo(
		() => [
			...serverRows.map((_, r) => {
				const edits = updates.get(r);
				return fields.map((f) => {
					const edit = edits?.get(f.name);
					if (edit === "unset") return undefined;
					if (edit) return shown(edit);
					return shown(original(r, f.name));
				});
			}),
			...inserts.map((doc) => fields.map((f) => shown(doc.get(f.name)))),
		],
		// original() reads serverRows and serverIndex, both listed.
		[serverRows, serverIndex, updates, inserts, fields],
	);

	const fieldType = (name: string): MongoCellType => {
		const t = fields.find((f) => f.name === name)?.type ?? "string";
		return t === "null" ? "string" : t;
	};

	/** Records a value for a field; `undefined` removes the field. */
	const setValue = (
		row: number,
		field: string,
		next: MongoCell | undefined,
		state: {
			updates: Map<number, Map<string, FieldEdit>>;
			inserts: Map<string, MongoCell>[];
		},
	) => {
		if (row < existingCount) {
			const before = original(row, field);
			const edits = new Map(state.updates.get(row) ?? []);
			if (next === undefined) {
				if (before) edits.set(field, "unset");
				else edits.delete(field);
			} else if (sameCell(before, next)) {
				edits.delete(field);
			} else {
				edits.set(field, next);
			}
			state.updates.set(row, edits);
		} else {
			const index = row - existingCount;
			while (state.inserts.length <= index) state.inserts.push(new Map());
			const doc = new Map(state.inserts[index]);
			if (next === undefined) doc.delete(field);
			else doc.set(field, next);
			state.inserts[index] = doc;
		}
	};

	const typedCell = (row: number, field: string, value: string): MongoCell => {
		const current =
			row < existingCount
				? (() => {
						const edit = updates.get(row)?.get(field);
						return edit && edit !== "unset" ? edit : original(row, field);
					})()
				: (inserts[row - existingCount]?.get(field) ?? null);
		const t = current && current.t !== "null" ? current.t : fieldType(field);
		return { t, v: value };
	};

	const onEdit = (edits: CellEdit[]) => {
		const state = {
			updates: new Map(updates),
			inserts: [...inserts],
		};
		for (const { row, col, value } of edits) {
			const field = columns[col]?.key;
			if (!field) continue;
			setValue(
				row,
				field,
				value === undefined
					? undefined
					: value === null
						? { t: "null", v: null }
						: typedCell(row, field, value),
				state,
			);
		}
		setUpdates(state.updates);
		setInserts(state.inserts);
	};

	const discard = () => {
		setUpdates(new Map());
		setInserts([]);
		setDeletes(new Set());
		setSaveError(null);
	};

	const idOf = (row: number) => original(row, "_id");

	const buildChanges = (): { changes: MongoChange[]; problems: string[] } => {
		const changes: MongoChange[] = [];
		const problems: string[] = [];
		const check = (where: string, field: string, cell: MongoCell) => {
			const problem = valueProblem(cell.t, cell.v ?? "");
			if (problem) {
				problems.push(
					`${where}, ${field}: expected ${problem}, got "${cell.v}"`,
				);
			}
		};
		for (const row of [...deletes].sort((a, b) => a - b)) {
			const id = idOf(row);
			if (id) {
				changes.push({
					kind: "delete",
					id: cellToEjson(id),
					label: id.v ?? "null",
				});
			}
		}
		for (const [row, edits] of updates) {
			if (deletes.has(row) || edits.size === 0) continue;
			const id = idOf(row);
			if (!id) {
				problems.push(`Row ${row + 1} has no _id, so it can't be updated`);
				continue;
			}
			const set: Record<string, MongoCell> = {};
			const unset: string[] = [];
			const expect: Record<string, MongoCell | null> = {};
			for (const [field, edit] of edits) {
				expect[field] = original(row, field);
				if (edit === "unset") unset.push(field);
				else {
					check(`Row ${row + 1}`, field, edit);
					set[field] = edit;
				}
			}
			changes.push({
				kind: "update",
				id: cellToEjson(id),
				label: id.v ?? "null",
				set,
				unset,
				expect,
			});
		}
		inserts.forEach((doc, i) => {
			for (const [field, cell] of doc)
				check(`New document ${i + 1}`, field, cell);
			changes.push({ kind: "insert", set: Object.fromEntries(doc) });
		});
		return { changes, problems };
	};

	const save = async () => {
		const { changes, problems } = buildChanges();
		if (problems.length > 0) {
			setSaveError(problems.join("\n"));
			return;
		}
		if (changes.length === 0) return;
		setSaving(true);
		setSaveError(null);
		try {
			const result = await apply.mutateAsync({
				mongoId,
				database,
				collectionDatabase: collection.database,
				collection: collection.name,
				changes,
			});
			notify("success", {
				header: `Saved ${result.applied} ${result.applied === 1 ? "change" : "changes"} to ${collection.name}`,
			});
			discard();
			setExtraFields([]);
			await Promise.all([documents.refetch(), refreshCatalog()]);
		} catch (e) {
			setSaveError(e instanceof Error ? e.message : String(e));
		} finally {
			setSaving(false);
		}
	};

	const addDocument = () => setInserts((rows) => [...rows, new Map()]);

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
		const copies = selectedRows.map((r) => {
			const doc = new Map<string, MongoCell>();
			for (const f of fields) {
				if (f.name === "_id") continue;
				const cell =
					r < existingCount
						? (() => {
								const edit = updates.get(r)?.get(f.name);
								if (edit === "unset") return null;
								return edit ?? original(r, f.name);
							})()
						: (inserts[r - existingCount]?.get(f.name) ?? null);
				if (cell) doc.set(f.name, cell);
			}
			return doc;
		});
		setInserts((rows) => [...rows, ...copies]);
	};

	const currentCell = (row: number, field: string): MongoCell | null => {
		if (row >= existingCount) {
			return inserts[row - existingCount]?.get(field) ?? null;
		}
		const edit = updates.get(row)?.get(field);
		if (edit === "unset") return null;
		return edit ?? original(row, field);
	};

	const openCellEditor = () => {
		if (!focus) return;
		const field = columns[focus.col]?.key;
		if (!field) return;
		const cell = currentCell(focus.row, field);
		setCellEditor({
			row: focus.row,
			field,
			type: cell?.t ?? fieldType(field),
			value: cell
				? isCompound(cell.t)
					? cell.c !== undefined
						? cellLiteral(cell)
						: (cell.v ?? "")
					: (cell.v ?? "")
				: "",
		});
	};

	const editAsJson = () => {
		if (!focus || focus.row >= existingCount) return;
		const id = idOf(focus.row);
		const row = serverRows[focus.row];
		if (!id || !row) return;
		const columnsOnServer = documents.data?.columns ?? [];
		setScript({
			header: `Edit document ${id.v}`,
			confirmLabel: "Replace document",
			successMessage: "Document replaced",
			script: `${collectionExpr(ref, database)}.replaceOne(\n  { _id: ${cellLiteral(id)} },\n  ${documentLiteral(columnsOnServer, row).replaceAll("\n", "\n  ")}\n);`,
		});
	};

	const insertJson = () =>
		setScript({
			header: `Insert into ${collection.name}`,
			confirmLabel: "Insert",
			successMessage: "Document inserted",
			script: `${collectionExpr(ref, database)}.insertOne({\n  \n});`,
		});

	const onSelectedRowsChange = useCallback(
		(rows: number[]) => setSelectedRows(rows),
		[],
	);
	const onFocusChange = useCallback(
		(cell: { row: number; col: number } | null) => setFocus(cell),
		[],
	);

	const total = documents.data?.total ?? 0;
	const capped = !!documents.data && total >= documents.data.countCap;
	const pagesCount = Math.max(1, Math.ceil(total / pageSize));
	const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
	const last = (page - 1) * pageSize + existingCount;
	const focusColumn = focus ? columns[focus.col] : undefined;
	const focusEditable = editable && !!focusColumn && !focusColumn.readOnly;

	const applyFilter = () => {
		setFilter(filterDraft);
		setPage(1);
	};

	return (
		<SpaceBetween size="s">
			<Header
				variant="h3"
				counter={
					documents.data
						? `(${first.toLocaleString()}–${last.toLocaleString()} of ${capped ? `${total.toLocaleString()}+` : total.toLocaleString()})`
						: undefined
				}
				description={
					!canWrite
						? "Read-only: you need permission to change services to edit documents."
						: collection.type === "view"
							? "Views are read-only."
							: "Double-click or type to edit; values keep their type. Delete sets a value to null."
				}
				actions={
					<SpaceBetween direction="horizontal" size="xs">
						<Button
							iconName="refresh"
							ariaLabel="Reload documents"
							loading={documents.isFetching}
							disabled={dirty}
							onClick={() => documents.refetch()}
						/>
						<ButtonDropdown
							items={[
								{ id: "json", text: "Export page as JSON" },
								{ id: "csv", text: "Export page as CSV" },
								{
									id: "cell",
									text: "Open value in editor",
									disabled: !focus,
								},
								...(editable
									? [
											{
												id: "edit-json",
												text: "Edit document as JSON",
												disabled: !focus || focus.row >= existingCount || dirty,
												disabledReason: dirty
													? "Save or discard your changes first."
													: "Select a cell in a saved document.",
											},
											{ id: "insert-json", text: "Insert document as JSON" },
											{
												id: "duplicate",
												text: "Duplicate selected documents",
												disabled: selectedRows.length === 0,
											},
											{ id: "add-field", text: "Add field" },
											{
												id: "null",
												text: "Set value to null",
												disabled: !focusEditable,
											},
											{
												id: "unset",
												text: "Remove field",
												disabled: !focusEditable,
											},
										]
									: []),
							]}
							onItemClick={({ detail }) => {
								if (detail.id === "json") {
									download(
										`${collection.name}.json`,
										JSON.stringify(
											gridRows.map((_, r) =>
												Object.fromEntries(
													fields.flatMap((f) => {
														const cell = currentCell(r, f.name);
														return cell ? [[f.name, relaxed(cell)]] : [];
													}),
												),
											),
											null,
											2,
										),
										"application/json",
									);
								} else if (detail.id === "csv") {
									download(
										`${collection.name}.csv`,
										[fields.map((f) => f.name), ...gridRows]
											.map((row) => row.map(csvValue).join(","))
											.join("\n"),
										"text/csv",
									);
								} else if (detail.id === "cell") openCellEditor();
								else if (detail.id === "edit-json") editAsJson();
								else if (detail.id === "insert-json") insertJson();
								else if (detail.id === "duplicate") duplicate();
								else if (detail.id === "add-field") {
									setAddField({ name: "", error: null });
								} else if (detail.id === "null" && focus) {
									onEdit([{ ...focus, value: null }]);
								} else if (detail.id === "unset" && focus) {
									onEdit([{ ...focus, value: undefined }]);
								}
							}}
						>
							Actions
						</ButtonDropdown>
						{editable && (
							<>
								<Button iconName="add-plus" onClick={addDocument}>
									Add document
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
									Preview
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
				{collection.name}
			</Header>

			<div className="flex flex-wrap items-start gap-2">
				<div className="min-w-0 flex-1">
					<Input
						value={filterDraft}
						placeholder='Filter, e.g. { status: "active", age: { $gt: 30 } }'
						disabled={dirty}
						onChange={({ detail }) => setFilterDraft(detail.value)}
						onKeyDown={({ detail }) => {
							if (detail.key === "Enter") applyFilter();
						}}
						ariaLabel="Filter"
					/>
				</div>
				<Button
					disabled={dirty || filterDraft === filter}
					onClick={applyFilter}
				>
					Apply
				</Button>
				<Button
					disabled={dirty || (!filter && !filterDraft)}
					onClick={() => {
						setFilterDraft("");
						setFilter("");
						setPage(1);
					}}
				>
					Clear
				</Button>
			</div>

			{documents.error && (
				<Alert type="error" header="Couldn't load documents">
					{documents.error.message}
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
				missingLabel="—"
				rowState={(r) =>
					r >= existingCount ? "new" : deletes.has(r) ? "deleted" : undefined
				}
				isDirty={(r, c) => {
					const field = columns[c]?.key ?? "";
					return r < existingCount
						? (updates.get(r)?.has(field) ?? false)
						: (inserts[r - existingCount]?.has(field) ?? false);
				}}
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
				loading={documents.isFetching && !documents.data}
				height="calc(100vh - 470px)"
				empty={
					<Box textAlign="center" padding="l">
						<Box variant="p" color="text-body-secondary">
							{filter
								? "No documents match this filter."
								: "This collection is empty."}
						</Box>
						{editable && <Button onClick={addDocument}>Add document</Button>}
					</Box>
				}
			/>

			<div className="flex flex-wrap items-center justify-between gap-2">
				<Box variant="small" color="text-body-secondary">
					{dirty
						? "Save or discard your changes to change page, sorting or filters."
						: "Click a header to sort, Shift+click to sort by more fields. — means the document has no such field."}
				</Box>
				<div className="flex items-center gap-3">
					<Select
						selectedOption={{
							value: String(pageSize),
							label: `${pageSize} documents`,
						}}
						options={PAGE_SIZES.map((n) => ({
							value: String(n),
							label: `${n} documents`,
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
				header="What saving will do"
				size="large"
				footer={
					<ModalFooter onCancel={() => setPreview(false)} cancelLabel="Close" />
				}
			>
				<SpaceBetween size="s">
					<Box variant="p" color="text-body-secondary">
						Each update only applies if the fields you changed still hold the
						values you loaded, so edits made by someone else in the meantime
						aren't overwritten.
					</Box>
					<CodeEditor
						language="javascript"
						value={
							preview
								? changesToShell(ref, buildChanges().changes, database)
								: ""
						}
						disabled
						lineWrapping
						wrapperClassName="h-96"
					/>
				</SpaceBetween>
			</Modal>

			<Modal
				visible={!!cellEditor}
				onDismiss={() => setCellEditor(null)}
				header={cellEditor ? `Edit ${cellEditor.field}` : "Edit value"}
				size="large"
				footer={
					<ModalFooter
						onCancel={() => setCellEditor(null)}
						primaryLabel={focusEditable ? "Apply" : undefined}
						disabled={
							!!cellEditor && !!valueProblem(cellEditor.type, cellEditor.value)
						}
						onPrimary={() => {
							if (!cellEditor) return;
							const state = {
								updates: new Map(updates),
								inserts: [...inserts],
							};
							setValue(
								cellEditor.row,
								cellEditor.field,
								cellEditor.type === "null"
									? { t: "null", v: null }
									: { t: cellEditor.type, v: cellEditor.value },
								state,
							);
							setUpdates(state.updates);
							setInserts(state.inserts);
							setCellEditor(null);
						}}
					/>
				}
			>
				{cellEditor && (
					<SpaceBetween size="m">
						<FormField
							label="Type"
							errorText={
								cellEditor.type !== "null"
									? (() => {
											const problem = valueProblem(
												cellEditor.type,
												cellEditor.value,
											);
											return problem ? `Enter ${problem}.` : undefined;
										})()
									: undefined
							}
						>
							<Select
								disabled={!focusEditable}
								selectedOption={{
									value: cellEditor.type,
									label: TYPE_LABEL[cellEditor.type],
								}}
								options={[
									...EDITABLE_TYPES,
									...(cellEditor.type === "other" ? ["other" as const] : []),
								].map((t) => ({ value: t, label: TYPE_LABEL[t] }))}
								onChange={({ detail }) =>
									setCellEditor({
										...cellEditor,
										type: detail.selectedOption.value as MongoCellType,
									})
								}
							/>
						</FormField>
						{cellEditor.type !== "null" && (
							<FormField
								label="Value"
								description={
									isCompound(cellEditor.type)
										? 'JSON or shell syntax, e.g. { city: "Oslo", at: ISODate("2024-01-31") }'
										: undefined
								}
								stretch
							>
								<CodeEditor
									language={
										isCompound(cellEditor.type) ? "javascript" : "properties"
									}
									value={cellEditor.value}
									disabled={!focusEditable}
									onChange={(value) => setCellEditor({ ...cellEditor, value })}
									lineWrapping
									wrapperClassName="h-80"
								/>
							</FormField>
						)}
					</SpaceBetween>
				)}
			</Modal>

			<Modal
				visible={!!addField}
				onDismiss={() => setAddField(null)}
				header="Add field"
				footer={
					<ModalFooter
						onCancel={() => setAddField(null)}
						primaryLabel="Add field"
						disabled={!addField?.name.trim()}
						onPrimary={() => {
							if (!addField) return;
							const name = addField.name.trim();
							const error = !EDITABLE_FIELD.test(name)
								? "Field names can't contain dots or start with $."
								: fields.some((f) => f.name === name)
									? "This field is already shown."
									: null;
							if (error) {
								setAddField({ ...addField, error });
								return;
							}
							setExtraFields((list) => [...list, name]);
							setAddField(null);
						}}
					/>
				}
			>
				{addField && (
					<FormField
						label="Name"
						description="Adds an empty column. Fill in values for the documents that should have it, then save."
						errorText={addField.error}
					>
						<Input
							value={addField.name}
							autoFocus
							onChange={({ detail }) =>
								setAddField({ name: detail.value, error: null })
							}
						/>
					</FormField>
				)}
			</Modal>

			<RunScriptModal
				visible={!!script}
				onDismiss={() => setScript(null)}
				header={script?.header ?? ""}
				confirmLabel={script?.confirmLabel}
				successMessage={script?.successMessage}
				script={script?.script ?? ""}
				onDone={() => void documents.refetch()}
			/>
		</SpaceBetween>
	);
};
