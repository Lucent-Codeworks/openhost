import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import { useEffect, useState } from "react";
import { useEditor } from "./editor-context";
import { RunSqlModal } from "./run-sql-modal";
import { RELATION_KIND_LABEL, type TableRef } from "./sql";

export type ObjectAction =
	| { type: "createSchema" }
	| { type: "dropSchema"; schema: string }
	| { type: "renameTable"; table: TableRef; kind: string }
	| { type: "truncateTable"; table: TableRef }
	| { type: "dropTable"; table: TableRef; kind: string }
	| { type: "commentTable"; table: TableRef; kind: string; comment: string }
	| { type: "createDatabase" }
	| { type: "dropDatabase"; database: string };

/** The small single-purpose schema and table changes, each a reviewed SQL statement. */
export const ObjectActionModal = ({
	action,
	onClose,
	onDatabaseChange,
}: {
	action: ObjectAction | null;
	onClose: () => void;
	onDatabaseChange?: (database: string | null) => void;
}) => {
	const { table: selected, selectTable, dialect } = useEditor();
	const noun = dialect.schemaNoun;
	const Noun = noun[0]?.toUpperCase() + noun.slice(1);
	const [name, setName] = useState("");
	const [cascade, setCascade] = useState(false);
	const [comment, setComment] = useState("");

	useEffect(() => {
		setCascade(false);
		setName(action?.type === "renameTable" ? action.table.name : "");
		setComment(action?.type === "commentTable" ? action.comment : "");
	}, [action]);

	if (!action) return null;
	const cascadeField = dialect.supportsCascade && (
		<Checkbox
			checked={cascade}
			onChange={({ detail }) => setCascade(detail.checked)}
		>
			Also drop objects that depend on it (CASCADE)
		</Checkbox>
	);
	const common = { visible: true, onDismiss: onClose };

	switch (action.type) {
		case "createSchema":
			return (
				<RunSqlModal
					{...common}
					header={`Create ${noun}`}
					confirmLabel={`Create ${noun}`}
					successMessage={`${Noun} ${name} created`}
					sql={name.trim() ? dialect.createSchema(name.trim()) : ""}
				>
					<FormField label="Name">
						<Input
							value={name}
							autoFocus
							onChange={({ detail }) => setName(detail.value)}
						/>
					</FormField>
				</RunSqlModal>
			);
		case "dropSchema":
			return (
				<RunSqlModal
					{...common}
					danger
					header={`Drop ${noun} ${action.schema}`}
					confirmLabel={`Drop ${noun}`}
					successMessage={`${Noun} ${action.schema} dropped`}
					description={
						dialect.supportsCascade
							? "The schema must be empty unless you drop its objects too."
							: "Every table, view and row in this database is deleted."
					}
					onDone={() => {
						if (selected?.schema === action.schema) selectTable(null);
					}}
					sql={dialect.dropSchema(action.schema, cascade)}
				>
					{cascadeField}
				</RunSqlModal>
			);
		case "renameTable": {
			const next = name.trim();
			return (
				<RunSqlModal
					{...common}
					header={`Rename ${action.table.name}`}
					confirmLabel="Rename"
					successMessage={`Renamed to ${next}`}
					onDone={() =>
						selectTable({ schema: action.table.schema, name: next })
					}
					sql={
						next && next !== action.table.name
							? dialect.renameRelation(action.table, action.kind, next)
							: ""
					}
				>
					<FormField label="New name">
						<Input
							value={name}
							autoFocus
							onChange={({ detail }) => setName(detail.value)}
						/>
					</FormField>
				</RunSqlModal>
			);
		}
		case "truncateTable":
			return (
				<RunSqlModal
					{...common}
					danger
					header={`Empty ${action.table.name}`}
					confirmLabel="Delete all rows"
					successMessage={`All rows in ${action.table.name} deleted`}
					description="Deletes every row in the table and resets its auto-increment counter."
					sql={dialect.truncate(action.table, cascade)}
				>
					{dialect.supportsCascade && (
						<Checkbox
							checked={cascade}
							onChange={({ detail }) => setCascade(detail.checked)}
						>
							Also empty tables that reference it (CASCADE)
						</Checkbox>
					)}
				</RunSqlModal>
			);
		case "dropTable": {
			const label = RELATION_KIND_LABEL[action.kind] ?? "Table";
			return (
				<RunSqlModal
					{...common}
					danger
					header={`Drop ${label.toLowerCase()} ${action.table.name}`}
					confirmLabel={`Drop ${label.toLowerCase()}`}
					successMessage={`${label} ${action.table.name} dropped`}
					onDone={() => {
						if (
							selected?.schema === action.table.schema &&
							selected.name === action.table.name
						) {
							selectTable(null);
						}
					}}
					sql={dialect.dropRelation(action.table, action.kind, cascade)}
				>
					{cascadeField}
				</RunSqlModal>
			);
		}
		case "commentTable":
			return (
				<RunSqlModal
					{...common}
					header={`Description of ${action.table.name}`}
					confirmLabel="Save"
					successMessage="Description saved"
					sql={dialect.commentRelation(action.table, action.kind, comment)}
				>
					<FormField
						label="Description"
						description="Stored as the table's comment."
					>
						<Input
							value={comment}
							autoFocus
							onChange={({ detail }) => setComment(detail.value)}
						/>
					</FormField>
				</RunSqlModal>
			);
		case "createDatabase":
			return (
				<RunSqlModal
					{...common}
					header="Create database"
					confirmLabel="Create database"
					successMessage={`Database ${name} created`}
					transaction={false}
					onDone={() => onDatabaseChange?.(name.trim())}
					sql={
						name.trim()
							? `CREATE DATABASE ${dialect.prettyIdent(name.trim())};`
							: ""
					}
				>
					<FormField label="Name">
						<Input
							value={name}
							autoFocus
							onChange={({ detail }) => setName(detail.value)}
						/>
					</FormField>
				</RunSqlModal>
			);
		case "dropDatabase":
			return (
				<RunSqlModal
					{...common}
					danger
					header={`Drop database ${action.database}`}
					confirmLabel="Drop database"
					successMessage={`Database ${action.database} dropped`}
					description="Every table and row in this database is deleted. Connected sessions are closed first."
					transaction={false}
					onDone={() => onDatabaseChange?.(null)}
					sql={`DROP DATABASE ${dialect.prettyIdent(action.database)} WITH (FORCE);`}
				/>
			);
	}
};
