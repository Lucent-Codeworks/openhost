import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import Autosuggest from "@cloudscape-design/components/autosuggest";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Select from "@cloudscape-design/components/select";
import { useEffect, useState } from "react";
import { useEditor } from "./editor-context";
import { RunSqlModal } from "./run-sql-modal";
import {
	COMMON_TYPES,
	type ColumnDraft,
	createTableSql,
	emptyColumn,
	prettyIdent,
} from "./sql";

const starterColumns = (): ColumnDraft[] => [
	{
		name: "id",
		type: "bigint GENERATED ALWAYS AS IDENTITY",
		nullable: false,
		default: "",
		primaryKey: true,
		unique: false,
	},
	{ ...emptyColumn(), name: "name", type: "text" },
	{
		name: "created_at",
		type: "timestamptz",
		nullable: false,
		default: "now()",
		primaryKey: false,
		unique: false,
	},
];

export const useTypeOptions = () => {
	const { catalog } = useEditor();
	return [
		...COMMON_TYPES,
		"bigint GENERATED ALWAYS AS IDENTITY",
		...(catalog?.enums ?? []).map((e) =>
			e.schema === "public"
				? prettyIdent(e.name)
				: `${prettyIdent(e.schema)}.${prettyIdent(e.name)}`,
		),
	].map((value) => ({ value }));
};

export const ColumnsEditor = ({
	columns,
	onChange,
}: {
	columns: ColumnDraft[];
	onChange: (columns: ColumnDraft[]) => void;
}) => {
	const typeOptions = useTypeOptions();
	const update = (index: number, patch: Partial<ColumnDraft>) =>
		onChange(columns.map((c, i) => (i === index ? { ...c, ...patch } : c)));
	return (
		<AttributeEditor
			items={columns}
			addButtonText="Add column"
			removeButtonText="Remove"
			onAddButtonClick={() => onChange([...columns, emptyColumn()])}
			onRemoveButtonClick={({ detail }) =>
				onChange(columns.filter((_, i) => i !== detail.itemIndex))
			}
			empty="No columns"
			definition={[
				{
					label: "Name",
					control: (item, i) => (
						<Input
							value={item.name}
							onChange={({ detail }) => update(i, { name: detail.value })}
						/>
					),
				},
				{
					label: "Type",
					control: (item, i) => (
						<Autosuggest
							value={item.type}
							options={typeOptions}
							enteredTextLabel={(value) => `Use "${value}"`}
							onChange={({ detail }) => update(i, { type: detail.value })}
						/>
					),
				},
				{
					label: "Default",
					control: (item, i) => (
						<Input
							value={item.default}
							placeholder="e.g. now(), 0, 'text'"
							onChange={({ detail }) => update(i, { default: detail.value })}
						/>
					),
				},
				{
					label: "Options",
					control: (item, i) => (
						<div className="flex flex-wrap gap-x-4">
							<Checkbox
								checked={item.primaryKey}
								onChange={({ detail }) =>
									update(i, { primaryKey: detail.checked })
								}
							>
								Primary key
							</Checkbox>
							<Checkbox
								checked={!item.nullable || item.primaryKey}
								disabled={item.primaryKey}
								onChange={({ detail }) =>
									update(i, { nullable: !detail.checked })
								}
							>
								Not null
							</Checkbox>
							<Checkbox
								checked={item.unique}
								disabled={item.primaryKey}
								onChange={({ detail }) => update(i, { unique: detail.checked })}
							>
								Unique
							</Checkbox>
						</div>
					),
				},
			]}
		/>
	);
};

export const CreateTableModal = ({
	visible,
	onDismiss,
	initialSchema,
}: {
	visible: boolean;
	onDismiss: () => void;
	initialSchema?: string;
}) => {
	const { catalog, selectTable } = useEditor();
	const schemas = catalog?.schemas.map((s) => s.name) ?? ["public"];
	const [schema, setSchema] = useState(initialSchema ?? "public");
	const [name, setName] = useState("");
	const [columns, setColumns] = useState<ColumnDraft[]>(starterColumns);

	useEffect(() => {
		if (visible) {
			setSchema(
				initialSchema ??
					(schemas.includes("public") ? "public" : (schemas[0] ?? "public")),
			);
			setName("");
			setColumns(starterColumns());
		}
	}, [visible]);

	const table = { schema, name: name.trim() };
	return (
		<RunSqlModal
			visible={visible}
			onDismiss={onDismiss}
			header="Create table"
			confirmLabel="Create table"
			successMessage={`Table ${table.name} created`}
			onDone={() => selectTable(table, "data")}
			sql={
				table.name && columns.some((c) => c.name.trim())
					? createTableSql(table, columns)
					: ""
			}
		>
			<ColumnLayout columns={2}>
				<FormField label="Schema">
					<Select
						selectedOption={{ value: schema }}
						options={schemas.map((value) => ({ value }))}
						onChange={({ detail }) =>
							setSchema(detail.selectedOption.value ?? "public")
						}
					/>
				</FormField>
				<FormField label="Table name">
					<Input
						value={name}
						autoFocus
						placeholder="customers"
						onChange={({ detail }) => setName(detail.value)}
					/>
				</FormField>
			</ColumnLayout>
			<FormField label="Columns" stretch>
				<ColumnsEditor columns={columns} onChange={setColumns} />
			</FormField>
		</RunSqlModal>
	);
};
