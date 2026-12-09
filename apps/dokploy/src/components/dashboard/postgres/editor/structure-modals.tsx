import Autosuggest from "@cloudscape-design/components/autosuggest";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Multiselect from "@cloudscape-design/components/multiselect";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tiles from "@cloudscape-design/components/tiles";
import { useEffect, useState } from "react";
import { useTypeOptions } from "./create-table-modal";
import { useEditor } from "./editor-context";
import { RunSqlModal } from "./run-sql-modal";
import {
	addColumnSql,
	alterColumnSql,
	type CatalogColumn,
	type ColumnDraft,
	columnsOf,
	emptyColumn,
	prettyIdent,
	prettyQualified,
	primaryKeyOf,
	type TableRef,
	tableKey,
} from "./sql";

export const ColumnModal = ({
	table,
	column,
	visible,
	onDismiss,
}: {
	table: TableRef;
	/** The column to edit; a new column when absent. */
	column?: CatalogColumn;
	visible: boolean;
	onDismiss: () => void;
}) => {
	const typeOptions = useTypeOptions();
	const [draft, setDraft] = useState<ColumnDraft & { comment: string }>({
		...emptyColumn(),
		comment: "",
	});

	useEffect(() => {
		if (!visible) return;
		setDraft(
			column
				? {
						name: column.name,
						type: column.type,
						nullable: column.nullable,
						default: column.default ?? "",
						primaryKey: false,
						unique: false,
						comment: column.comment ?? "",
					}
				: { ...emptyColumn(), comment: "" },
		);
	}, [visible, column]);

	const set = (patch: Partial<typeof draft>) =>
		setDraft((d) => ({ ...d, ...patch }));

	const sql = column
		? alterColumnSql(table, column, draft)
		: draft.name.trim() && draft.type.trim()
			? [
					addColumnSql(table, draft),
					draft.comment.trim()
						? `COMMENT ON COLUMN ${prettyQualified(table)}.${prettyIdent(draft.name.trim())} IS '${draft.comment.trim().replaceAll("'", "''")}';`
						: "",
				]
					.filter(Boolean)
					.join("\n")
			: "";

	return (
		<RunSqlModal
			visible={visible}
			onDismiss={onDismiss}
			header={column ? `Edit column ${column.name}` : "Add column"}
			confirmLabel={column ? "Save column" : "Add column"}
			successMessage={column ? "Column updated" : `Column ${draft.name} added`}
			description={
				column && draft.type.trim() !== column.type
					? "Changing the type converts existing values with a cast; it fails if a value can't be converted."
					: undefined
			}
			sql={sql}
		>
			<ColumnLayout columns={2}>
				<FormField label="Name">
					<Input
						value={draft.name}
						autoFocus
						onChange={({ detail }) => set({ name: detail.value })}
					/>
				</FormField>
				<FormField label="Type">
					<Autosuggest
						value={draft.type}
						options={typeOptions}
						enteredTextLabel={(value) => `Use "${value}"`}
						onChange={({ detail }) => set({ type: detail.value })}
					/>
				</FormField>
				<FormField label="Default" description="An SQL expression.">
					<Input
						value={draft.default}
						placeholder="e.g. now(), 0, 'pending'"
						onChange={({ detail }) => set({ default: detail.value })}
					/>
				</FormField>
				<FormField label="Description">
					<Input
						value={draft.comment}
						onChange={({ detail }) => set({ comment: detail.value })}
					/>
				</FormField>
			</ColumnLayout>
			<SpaceBetween direction="horizontal" size="l">
				<Checkbox
					checked={!draft.nullable}
					onChange={({ detail }) => set({ nullable: !detail.checked })}
				>
					Not null
				</Checkbox>
				{!column && (
					<Checkbox
						checked={draft.unique}
						onChange={({ detail }) => set({ unique: detail.checked })}
					>
						Unique
					</Checkbox>
				)}
			</SpaceBetween>
		</RunSqlModal>
	);
};

type ConstraintType = "p" | "u" | "f" | "c";

const ACTIONS = ["NO ACTION", "RESTRICT", "CASCADE", "SET NULL", "SET DEFAULT"];

export const ConstraintModal = ({
	table,
	visible,
	onDismiss,
}: {
	table: TableRef;
	visible: boolean;
	onDismiss: () => void;
}) => {
	const { catalog } = useEditor();
	const columns = columnsOf(catalog, table).map((c) => c.name);
	const hasPk = primaryKeyOf(catalog, table).length > 0;
	const [type, setType] = useState<ConstraintType>("f");
	const [name, setName] = useState("");
	const [selected, setSelected] = useState<string[]>([]);
	const [refTable, setRefTable] = useState<string>("");
	const [refColumns, setRefColumns] = useState<string[]>([]);
	const [onDelete, setOnDelete] = useState("NO ACTION");
	const [onUpdate, setOnUpdate] = useState("NO ACTION");
	const [check, setCheck] = useState("");

	useEffect(() => {
		if (!visible) return;
		setType(hasPk ? "f" : "p");
		setName("");
		setSelected([]);
		setRefTable("");
		setRefColumns([]);
		setOnDelete("NO ACTION");
		setOnUpdate("NO ACTION");
		setCheck("");
	}, [visible]);

	const tables = (catalog?.tables ?? []).filter(
		(t) => t.kind === "r" || t.kind === "p",
	);
	const ref = tables.find((t) => tableKey(t) === refTable);
	const refCandidates = ref ? columnsOf(catalog, ref).map((c) => c.name) : [];

	useEffect(() => {
		if (ref) setRefColumns(primaryKeyOf(catalog, ref));
	}, [refTable]);

	const cols = selected.map(prettyIdent).join(", ");
	const prefix = `ALTER TABLE ${prettyQualified(table)} ADD${name.trim() ? ` CONSTRAINT ${prettyIdent(name.trim())}` : ""}`;
	let sql = "";
	if ((type === "p" || type === "u") && selected.length > 0) {
		sql = `${prefix} ${type === "p" ? "PRIMARY KEY" : "UNIQUE"} (${cols});`;
	} else if (type === "c" && check.trim()) {
		sql = `${prefix} CHECK (${check.trim()});`;
	} else if (
		type === "f" &&
		selected.length > 0 &&
		ref &&
		refColumns.length > 0
	) {
		sql = `${prefix} FOREIGN KEY (${cols}) REFERENCES ${prettyQualified(ref)} (${refColumns.map(prettyIdent).join(", ")})${onDelete !== "NO ACTION" ? ` ON DELETE ${onDelete}` : ""}${onUpdate !== "NO ACTION" ? ` ON UPDATE ${onUpdate}` : ""};`;
	}

	const columnPicker = (
		<FormField label="Columns">
			<Multiselect
				selectedOptions={selected.map((value) => ({ value }))}
				options={columns.map((value) => ({ value }))}
				onChange={({ detail }) =>
					setSelected(detail.selectedOptions.map((o) => o.value ?? ""))
				}
				placeholder="Choose columns"
			/>
		</FormField>
	);

	return (
		<RunSqlModal
			visible={visible}
			onDismiss={onDismiss}
			header="Add constraint"
			confirmLabel="Add constraint"
			successMessage="Constraint added"
			sql={sql}
		>
			<Tiles
				value={type}
				onChange={({ detail }) => setType(detail.value as ConstraintType)}
				columns={4}
				items={[
					{
						value: "p",
						label: "Primary key",
						description: "Identifies each row",
						disabled: hasPk,
					},
					{
						value: "f",
						label: "Foreign key",
						description: "Points at another table",
					},
					{ value: "u", label: "Unique", description: "No duplicate values" },
					{ value: "c", label: "Check", description: "A rule rows must pass" },
				]}
			/>
			<FormField
				label="Name"
				description="Optional. Postgres picks one if empty."
			>
				<Input value={name} onChange={({ detail }) => setName(detail.value)} />
			</FormField>
			{(type === "p" || type === "u") && columnPicker}
			{type === "c" && (
				<FormField
					label="Condition"
					description="An SQL expression, e.g. price >= 0"
				>
					<Input
						value={check}
						onChange={({ detail }) => setCheck(detail.value)}
					/>
				</FormField>
			)}
			{type === "f" && (
				<SpaceBetween size="l">
					{columnPicker}
					<ColumnLayout columns={2}>
						<FormField label="Referenced table">
							<Select
								selectedOption={
									ref ? { value: refTable, label: tableKey(ref) } : null
								}
								placeholder="Choose a table"
								filteringType="auto"
								options={tables.map((t) => ({
									value: tableKey(t),
									label: tableKey(t),
								}))}
								onChange={({ detail }) =>
									setRefTable(detail.selectedOption.value ?? "")
								}
							/>
						</FormField>
						<FormField label="Referenced columns">
							<Multiselect
								selectedOptions={refColumns.map((value) => ({ value }))}
								options={refCandidates.map((value) => ({ value }))}
								onChange={({ detail }) =>
									setRefColumns(
										detail.selectedOptions.map((o) => o.value ?? ""),
									)
								}
								placeholder="Choose columns"
							/>
						</FormField>
						<FormField label="On delete">
							<Select
								selectedOption={{ value: onDelete }}
								options={ACTIONS.map((value) => ({ value }))}
								onChange={({ detail }) =>
									setOnDelete(detail.selectedOption.value ?? "NO ACTION")
								}
							/>
						</FormField>
						<FormField label="On update">
							<Select
								selectedOption={{ value: onUpdate }}
								options={ACTIONS.map((value) => ({ value }))}
								onChange={({ detail }) =>
									setOnUpdate(detail.selectedOption.value ?? "NO ACTION")
								}
							/>
						</FormField>
					</ColumnLayout>
				</SpaceBetween>
			)}
		</RunSqlModal>
	);
};

const METHODS = ["btree", "hash", "gin", "gist", "brin"];

export const IndexModal = ({
	table,
	visible,
	onDismiss,
}: {
	table: TableRef;
	visible: boolean;
	onDismiss: () => void;
}) => {
	const { catalog } = useEditor();
	const columns = columnsOf(catalog, table).map((c) => c.name);
	const [name, setName] = useState("");
	const [selected, setSelected] = useState<string[]>([]);
	const [method, setMethod] = useState("btree");
	const [unique, setUnique] = useState(false);
	const [concurrently, setConcurrently] = useState(false);
	const [where, setWhere] = useState("");

	useEffect(() => {
		if (!visible) return;
		setName("");
		setSelected([]);
		setMethod("btree");
		setUnique(false);
		setConcurrently(false);
		setWhere("");
	}, [visible]);

	const sql =
		selected.length > 0
			? `CREATE ${unique ? "UNIQUE " : ""}INDEX ${concurrently ? "CONCURRENTLY " : ""}${name.trim() ? `${prettyIdent(name.trim())} ` : ""}ON ${prettyQualified(table)}${method !== "btree" ? ` USING ${method}` : ""} (${selected.map(prettyIdent).join(", ")})${where.trim() ? ` WHERE ${where.trim()}` : ""};`
			: "";

	return (
		<RunSqlModal
			visible={visible}
			onDismiss={onDismiss}
			header="Create index"
			confirmLabel="Create index"
			successMessage="Index created"
			transaction={!concurrently}
			sql={sql}
		>
			<ColumnLayout columns={2}>
				<FormField label="Columns">
					<Multiselect
						selectedOptions={selected.map((value) => ({ value }))}
						options={columns.map((value) => ({ value }))}
						onChange={({ detail }) =>
							setSelected(detail.selectedOptions.map((o) => o.value ?? ""))
						}
						placeholder="Choose columns, in order"
					/>
				</FormField>
				<FormField label="Name" description="Optional.">
					<Input
						value={name}
						onChange={({ detail }) => setName(detail.value)}
					/>
				</FormField>
				<FormField label="Method">
					<Select
						selectedOption={{ value: method }}
						options={METHODS.map((value) => ({ value }))}
						onChange={({ detail }) =>
							setMethod(detail.selectedOption.value ?? "btree")
						}
					/>
				</FormField>
				<FormField
					label="Only rows where"
					description="Optional, for a partial index."
				>
					<Input
						value={where}
						onChange={({ detail }) => setWhere(detail.value)}
					/>
				</FormField>
			</ColumnLayout>
			<SpaceBetween direction="horizontal" size="l">
				<Checkbox
					checked={unique}
					onChange={({ detail }) => setUnique(detail.checked)}
				>
					Unique
				</Checkbox>
				<Checkbox
					checked={concurrently}
					onChange={({ detail }) => setConcurrently(detail.checked)}
				>
					Build without locking writes (CONCURRENTLY)
				</Checkbox>
			</SpaceBetween>
		</RunSqlModal>
	);
};
