import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import { type CollectionRef, collectionExpr } from "./mongo-code";
import { useMongoEditor } from "./mongo-context";
import { RunScriptModal } from "./run-script-modal";

export type CollectionAction =
	| { type: "createCollection"; database: string }
	| { type: "createDatabase" }
	| { type: "dropDatabase"; database: string }
	| { type: "renameCollection"; ref: CollectionRef }
	| { type: "emptyCollection"; ref: CollectionRef }
	| { type: "dropCollection"; ref: CollectionRef; isView: boolean };

const js = (text: string) => JSON.stringify(text);

export const CollectionActionModal = ({
	action,
	onClose,
}: {
	action: CollectionAction | null;
	onClose: () => void;
}) => {
	const { database, collection, selectCollection, selectDatabase } =
		useMongoEditor();
	const [dbName, setDbName] = useState("");
	const [name, setName] = useState("");
	const [capped, setCapped] = useState(false);
	const [cappedSize, setCappedSize] = useState("1048576");

	useEffect(() => {
		if (!action) return;
		setDbName(action.type === "createCollection" ? action.database : "");
		setName(action.type === "renameCollection" ? action.ref.name : "");
		setCapped(false);
		setCappedSize("1048576");
	}, [action]);

	if (!action) return null;

	if (action.type === "createCollection" || action.type === "createDatabase") {
		const newDatabase = action.type === "createDatabase";
		const size = Number.parseInt(cappedSize, 10);
		const options =
			capped && size > 0 ? `, { capped: true, size: ${size} }` : "";
		const script =
			dbName.trim() && name.trim()
				? `db.getSiblingDB(${js(dbName.trim())}).createCollection(${js(name.trim())}${options});`
				: "";
		return (
			<RunScriptModal
				visible
				onDismiss={onClose}
				header={newDatabase ? "Create database" : "Create collection"}
				confirmLabel={newDatabase ? "Create database" : "Create collection"}
				successMessage={
					newDatabase
						? `Database ${dbName.trim()} created`
						: `Collection ${name.trim()} created`
				}
				description={
					newDatabase
						? "MongoDB creates a database with its first collection."
						: undefined
				}
				script={script}
				onDone={() => {
					selectDatabase(dbName.trim());
					selectCollection(
						{ database: dbName.trim(), name: name.trim() },
						"documents",
					);
				}}
			>
				<ColumnLayout columns={2}>
					<FormField label="Database">
						<Input
							value={dbName}
							autoFocus={newDatabase}
							onChange={({ detail }) => setDbName(detail.value)}
						/>
					</FormField>
					<FormField
						label={newDatabase ? "First collection" : "Collection name"}
					>
						<Input
							value={name}
							autoFocus={!newDatabase}
							onChange={({ detail }) => setName(detail.value)}
						/>
					</FormField>
				</ColumnLayout>
				<SpaceBetween size="s">
					<Checkbox
						checked={capped}
						onChange={({ detail }) => setCapped(detail.checked)}
						description="Keeps a fixed size by dropping the oldest documents."
					>
						Capped collection
					</Checkbox>
					{capped && (
						<FormField label="Maximum size in bytes">
							<Input
								type="number"
								value={cappedSize}
								onChange={({ detail }) => setCappedSize(detail.value)}
							/>
						</FormField>
					)}
				</SpaceBetween>
			</RunScriptModal>
		);
	}

	if (action.type === "dropDatabase") {
		return (
			<RunScriptModal
				visible
				onDismiss={onClose}
				header={`Drop database ${action.database}`}
				confirmLabel="Drop database"
				successMessage={`Database ${action.database} dropped`}
				description="Every collection and document in this database is deleted."
				danger
				script={`db.getSiblingDB(${js(action.database)}).dropDatabase();`}
				onDone={() => {
					if (collection?.database === action.database) {
						selectCollection(null);
					}
				}}
			/>
		);
	}

	const coll = collectionExpr(action.ref, database);

	if (action.type === "renameCollection") {
		const next = name.trim();
		return (
			<RunScriptModal
				visible
				onDismiss={onClose}
				header={`Rename ${action.ref.name}`}
				confirmLabel="Rename"
				successMessage={`Renamed to ${next}`}
				script={
					next && next !== action.ref.name
						? `${coll}.renameCollection(${js(next)});`
						: ""
				}
				onDone={() =>
					selectCollection({ database: action.ref.database, name: next })
				}
			>
				<FormField label="New name">
					<Input
						value={name}
						autoFocus
						onChange={({ detail }) => setName(detail.value)}
					/>
				</FormField>
			</RunScriptModal>
		);
	}

	if (action.type === "emptyCollection") {
		return (
			<RunScriptModal
				visible
				onDismiss={onClose}
				header={`Delete all documents in ${action.ref.name}`}
				confirmLabel="Delete all documents"
				successMessage={`${action.ref.name} emptied`}
				description="The collection, its indexes and validation rules stay."
				danger
				script={`${coll}.deleteMany({});`}
			/>
		);
	}

	return (
		<RunScriptModal
			visible
			onDismiss={onClose}
			header={`Drop ${action.isView ? "view" : "collection"} ${action.ref.name}`}
			confirmLabel={action.isView ? "Drop view" : "Drop collection"}
			successMessage={`${action.ref.name} dropped`}
			danger
			script={`${coll}.drop();`}
			onDone={() => {
				if (
					collection?.database === action.ref.database &&
					collection.name === action.ref.name
				) {
					selectCollection(null);
				}
			}}
		/>
	);
};
