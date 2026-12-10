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
import { type ColumnDraft, emptyColumn } from "./sql";

export const useTypeOptions = () => {
	const { catalog, dialect } = useEditor();
	return [
		...dialect.commonTypes,
		...(catalog?.enums ?? []).map((e) =>
			dialect.prettyQualified({ schema: e.schema, name: e.name }),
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
							placeholder="e.g. 0, 'text'"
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
	const { catalog, dialect, selectTable } = useEditor();
	const schemas = catalog?.schemas.map((s) => s.name) ?? [];
	const [schema, setSchema] = useState(
		initialSchema ?? dialect.defaultSchema(catalog),
	);
	const [name, setName] = useState("");
	const [columns, setColumns] = useState<ColumnDraft[]>(dialect.starterColumns);

	useEffect(() => {
		if (visible) {
			setSchema(initialSchema ?? dialect.defaultSchema(catalog));
			setName("");
			setColumns(dialect.starterColumns());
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
					? dialect.createTable(table, columns)
					: ""
			}
		>
			<ColumnLayout columns={2}>
				<FormField label={dialect.schemasAreDatabases ? "Database" : "Schema"}>
					<Select
						selectedOption={{ value: schema }}
						options={schemas.map((value) => ({ value }))}
						onChange={({ detail }) =>
							setSchema(detail.selectedOption.value ?? schema)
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
