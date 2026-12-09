import Autosuggest from "@cloudscape-design/components/autosuggest";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useEffect, useState } from "react";
import { formatBytes } from "~/components/dashboard/database/editor/sql";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";
import {
	type CollectionRef,
	collectionExpr,
	type MongoCellType,
	type MongoCollection,
	type MongoIndex,
	TYPE_LABEL,
} from "./mongo-code";
import { useMongoEditor } from "./mongo-context";
import { RunScriptModal } from "./run-script-modal";

const js = (text: string) => JSON.stringify(text);
const IDENT = /^[A-Za-z_$][\w$]*$/;
const key = (name: string) => (IDENT.test(name) ? name : js(name));

const INDEX_DIRECTIONS = [
	{ value: "1", label: "Ascending" },
	{ value: "-1", label: "Descending" },
	{ value: '"text"', label: "Text" },
	{ value: '"hashed"', label: "Hashed" },
	{ value: '"2dsphere"', label: "2dsphere" },
];

const indexProperties = (ix: MongoIndex) =>
	[
		ix.name === "_id_" ? "default" : null,
		ix.unique ? "unique" : null,
		ix.sparse ? "sparse" : null,
		ix.hidden ? "hidden" : null,
		ix.expireAfterSeconds !== null ? `TTL ${ix.expireAfterSeconds}s` : null,
		ix.partialFilter ? "partial" : null,
	].filter((p): p is string => !!p);

type IndexField = { field: string; direction: string };

const IndexModal = ({
	collection,
	visible,
	onDismiss,
	fieldOptions,
}: {
	collection: CollectionRef;
	visible: boolean;
	onDismiss: () => void;
	fieldOptions: string[];
}) => {
	const { database } = useMongoEditor();
	const [keys, setKeys] = useState<IndexField[]>([]);
	const [name, setName] = useState("");
	const [unique, setUnique] = useState(false);
	const [sparse, setSparse] = useState(false);
	const [hidden, setHidden] = useState(false);
	const [ttl, setTtl] = useState("");
	const [partial, setPartial] = useState("");

	useEffect(() => {
		if (!visible) return;
		setKeys([{ field: "", direction: "1" }]);
		setName("");
		setUnique(false);
		setSparse(false);
		setHidden(false);
		setTtl("");
		setPartial("");
	}, [visible]);

	const used = keys.filter((k) => k.field.trim());
	const options = [
		name.trim() ? `name: ${js(name.trim())}` : null,
		unique ? "unique: true" : null,
		sparse ? "sparse: true" : null,
		hidden ? "hidden: true" : null,
		ttl.trim() && Number(ttl) >= 0
			? `expireAfterSeconds: ${Number.parseInt(ttl, 10)}`
			: null,
		partial.trim() ? `partialFilterExpression: ${partial.trim()}` : null,
	].filter(Boolean);
	const script =
		used.length > 0
			? `${collectionExpr(collection, database)}.createIndex({ ${used
					.map((k) => `${key(k.field.trim())}: ${k.direction}`)
					.join(
						", ",
					)} }${options.length ? `, { ${options.join(", ")} }` : ""});`
			: "";

	return (
		<RunScriptModal
			visible={visible}
			onDismiss={onDismiss}
			header="Create index"
			confirmLabel="Create index"
			successMessage="Index created"
			script={script}
		>
			<SpaceBetween size="s">
				{keys.map((k, i) => (
					<ColumnLayout columns={3} key={i}>
						<FormField label={i === 0 ? "Field" : undefined}>
							<Autosuggest
								value={k.field}
								placeholder="Field, e.g. address.city"
								options={fieldOptions.map((value) => ({ value }))}
								enteredTextLabel={(value) => `Use "${value}"`}
								onChange={({ detail }) =>
									setKeys(
										keys.map((x, j) =>
											j === i ? { ...x, field: detail.value } : x,
										),
									)
								}
							/>
						</FormField>
						<FormField label={i === 0 ? "Type" : undefined}>
							<Select
								selectedOption={
									INDEX_DIRECTIONS.find((d) => d.value === k.direction) ?? null
								}
								options={INDEX_DIRECTIONS}
								onChange={({ detail }) =>
									setKeys(
										keys.map((x, j) =>
											j === i
												? {
														...x,
														direction: detail.selectedOption.value ?? "1",
													}
												: x,
										),
									)
								}
							/>
						</FormField>
						<FormField label={i === 0 ? " " : undefined}>
							<Button
								iconName="remove"
								variant="icon"
								ariaLabel="Remove field"
								disabled={keys.length === 1}
								onClick={() => setKeys(keys.filter((_, j) => j !== i))}
							/>
						</FormField>
					</ColumnLayout>
				))}
				<Button
					iconName="add-plus"
					onClick={() => setKeys([...keys, { field: "", direction: "1" }])}
				>
					Add field
				</Button>
			</SpaceBetween>
			<ColumnLayout columns={2}>
				<FormField label="Name" description="Optional.">
					<Input
						value={name}
						onChange={({ detail }) => setName(detail.value)}
					/>
				</FormField>
				<FormField
					label="Expire documents after (seconds)"
					description="Optional. Needs a single date field."
				>
					<Input
						type="number"
						value={ttl}
						onChange={({ detail }) => setTtl(detail.value)}
					/>
				</FormField>
			</ColumnLayout>
			<FormField
				label="Only documents matching"
				description='Optional, for a partial index, e.g. { status: "active" }'
				stretch
			>
				<Input
					value={partial}
					onChange={({ detail }) => setPartial(detail.value)}
				/>
			</FormField>
			<SpaceBetween direction="horizontal" size="l">
				<Checkbox
					checked={unique}
					onChange={({ detail }) => setUnique(detail.checked)}
				>
					Unique
				</Checkbox>
				<Checkbox
					checked={sparse}
					onChange={({ detail }) => setSparse(detail.checked)}
				>
					Sparse
				</Checkbox>
				<Checkbox
					checked={hidden}
					onChange={({ detail }) => setHidden(detail.checked)}
				>
					Hidden from the query planner
				</Checkbox>
			</SpaceBetween>
		</RunScriptModal>
	);
};

const ValidationModal = ({
	collection,
	visible,
	onDismiss,
}: {
	collection: MongoCollection;
	visible: boolean;
	onDismiss: () => void;
}) => {
	const [validator, setValidator] = useState("");
	const [level, setLevel] = useState("strict");
	const [action, setAction] = useState("error");

	useEffect(() => {
		if (!visible) return;
		setValidator(
			collection.validator
				? JSON.stringify(JSON.parse(collection.validator), null, 2)
				: `{\n  $jsonSchema: {\n    bsonType: "object",\n    required: [],\n    properties: {}\n  }\n}`,
		);
		setLevel(collection.validationLevel ?? "strict");
		setAction(collection.validationAction ?? "error");
	}, [visible, collection]);

	const script = `db.getSiblingDB(${js(collection.database)}).runCommand({\n  collMod: ${js(collection.name)},\n  validator: ${validator.trim() ? validator.trim().replaceAll("\n", "\n  ") : "{}"},\n  validationLevel: ${js(level)},\n  validationAction: ${js(action)}\n});`;

	return (
		<RunScriptModal
			visible={visible}
			onDismiss={onDismiss}
			header={`Validation rules for ${collection.name}`}
			confirmLabel="Save rules"
			successMessage="Validation rules saved"
			description="New and updated documents must match these rules. An empty validator {} turns validation off."
			script={script}
		>
			<FormField label="Validator" stretch>
				<CodeEditor
					language="javascript"
					value={validator}
					onChange={setValidator}
					wrapperClassName="h-56"
				/>
			</FormField>
			<ColumnLayout columns={2}>
				<FormField label="Level">
					<Select
						selectedOption={{ value: level }}
						options={[
							{ value: "strict", description: "Every insert and update" },
							{
								value: "moderate",
								description: "Skips documents that already break the rules",
							},
							{ value: "off" },
						]}
						onChange={({ detail }) =>
							setLevel(detail.selectedOption.value ?? "strict")
						}
					/>
				</FormField>
				<FormField label="When a document breaks the rules">
					<Select
						selectedOption={{
							value: action,
							label:
								action === "error"
									? "Reject it"
									: "Accept it and log a warning",
						}}
						options={[
							{ value: "error", label: "Reject it" },
							{ value: "warn", label: "Accept it and log a warning" },
						]}
						onChange={({ detail }) =>
							setAction(detail.selectedOption.value ?? "error")
						}
					/>
				</FormField>
			</ColumnLayout>
		</RunScriptModal>
	);
};

export const CollectionStructure = ({
	collection,
}: {
	collection: MongoCollection;
}) => {
	const { mongoId, database, canWrite } = useMongoEditor();
	const ref = { database: collection.database, name: collection.name };
	const isView = collection.type === "view";
	const fields = api.mongoEditor.fields.useQuery(
		{
			mongoId,
			database,
			collectionDatabase: collection.database,
			collection: collection.name,
		},
		{ refetchOnWindowFocus: false, enabled: collection.count > 0 || isView },
	);
	const [selectedIndex, setSelectedIndex] = useState<MongoIndex[]>([]);
	const [indexModal, setIndexModal] = useState(false);
	const [validationModal, setValidationModal] = useState(false);
	const [script, setScript] = useState<{
		header: string;
		confirmLabel: string;
		successMessage: string;
		script: string;
		danger?: boolean;
	} | null>(null);

	const coll = collectionExpr(ref, database);
	const sampled = fields.data?.sampled ?? 0;
	const fieldPaths = (fields.data?.fields ?? []).map((f) => f.path);
	const index = selectedIndex[0];

	return (
		<SpaceBetween size="l">
			<Container
				header={
					<Header
						variant="h2"
						description={
							isView
								? `A view over ${collection.viewOn ?? "another collection"}`
								: collection.type === "timeseries"
									? "Time series collection"
									: collection.capped
										? "Capped collection"
										: undefined
						}
					>
						{collection.name}
					</Header>
				}
			>
				{isView ? (
					<FormField label="Pipeline" stretch>
						<CodeEditor
							language="json"
							value={
								collection.pipeline
									? JSON.stringify(JSON.parse(collection.pipeline), null, 2)
									: "[]"
							}
							disabled
							wrapperClassName="h-56"
						/>
					</FormField>
				) : (
					<KeyValuePairs
						columns={4}
						items={[
							{
								label: "Documents",
								value: collection.count.toLocaleString(),
							},
							{ label: "Data size", value: formatBytes(collection.size) },
							{
								label: "Storage size",
								value: formatBytes(collection.storageSize),
							},
							{
								label: "Average document",
								value: formatBytes(collection.avgObjSize),
							},
							{
								label: "Indexes",
								value: `${collection.indexes.length} · ${formatBytes(collection.indexSize)}`,
							},
						]}
					/>
				)}
			</Container>

			<Table
				variant="container"
				header={
					<Header
						counter={fields.data ? `(${fields.data.fields.length})` : undefined}
						description={
							sampled > 0
								? `Found in a random sample of ${sampled.toLocaleString()} documents. Documents can differ; MongoDB doesn't enforce fields unless validation rules do.`
								: "Fields found in a random sample of documents."
						}
						actions={
							<Button
								iconName="refresh"
								ariaLabel="Sample again"
								loading={fields.isFetching}
								onClick={() => fields.refetch()}
							/>
						}
					>
						Fields
					</Header>
				}
				loading={fields.isLoading && fields.fetchStatus !== "idle"}
				loadingText="Sampling documents"
				items={fields.data?.fields ?? []}
				empty={
					<Box textAlign="center" color="text-body-secondary">
						{fields.error ? fields.error.message : "No documents to sample"}
					</Box>
				}
				columnDefinitions={[
					{
						id: "path",
						header: "Field",
						cell: (f) => (
							<span
								style={{
									paddingLeft: (f.path.split(".").length - 1) * 16,
								}}
							>
								{f.path.split(".").at(-1)}
							</span>
						),
					},
					{
						id: "types",
						header: "Types",
						cell: (f) => (
							<SpaceBetween direction="horizontal" size="xxs">
								{Object.entries(f.types)
									.sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
									.map(([t, n]) => (
										<Badge key={t} color={t === "null" ? "grey" : "blue"}>
											{TYPE_LABEL[t as MongoCellType]}
											{Object.keys(f.types).length > 1
												? ` ${Math.round(((n ?? 0) / f.count) * 100)}%`
												: ""}
										</Badge>
									))}
							</SpaceBetween>
						),
					},
					{
						id: "presence",
						header: "In documents",
						cell: (f) =>
							sampled > 0 ? `${Math.round((f.count / sampled) * 100)}%` : "-",
					},
				]}
			/>

			{!isView && (
				<Table
					variant="container"
					selectionType={canWrite ? "single" : undefined}
					selectedItems={selectedIndex}
					onSelectionChange={({ detail }) =>
						setSelectedIndex(detail.selectedItems)
					}
					trackBy="name"
					header={
						<Header
							counter={`(${collection.indexes.length})`}
							actions={
								canWrite && (
									<SpaceBetween direction="horizontal" size="xs">
										<ButtonDropdown
											disabled={!index || index.name === "_id_"}
											items={[
												{
													id: "hide",
													text: index?.hidden
														? "Unhide index"
														: "Hide from query planner",
												},
												{ id: "drop", text: "Drop index" },
											]}
											onItemClick={({ detail }) => {
												if (!index) return;
												if (detail.id === "drop") {
													setScript({
														header: `Drop index ${index.name}`,
														confirmLabel: "Drop index",
														successMessage: `Index ${index.name} dropped`,
														script: `${coll}.dropIndex(${js(index.name)});`,
														danger: true,
													});
												} else {
													setScript({
														header: `${index.hidden ? "Unhide" : "Hide"} index ${index.name}`,
														confirmLabel: index.hidden ? "Unhide" : "Hide",
														successMessage: `Index ${index.name} ${index.hidden ? "unhidden" : "hidden"}`,
														script: `${coll}.${index.hidden ? "unhideIndex" : "hideIndex"}(${js(index.name)});`,
													});
												}
											}}
										>
											Actions
										</ButtonDropdown>
										<Button
											iconName="add-plus"
											onClick={() => setIndexModal(true)}
										>
											Create index
										</Button>
									</SpaceBetween>
								)
							}
						>
							Indexes
						</Header>
					}
					items={collection.indexes}
					columnDefinitions={[
						{ id: "name", header: "Name", cell: (ix) => ix.name },
						{
							id: "keys",
							header: "Keys",
							cell: (ix) => (
								<Box variant="code">
									{ix.fields
										.map((f) =>
											/^-?1$/.test(f.direction)
												? `${f.field} ${f.direction === "1" ? "↑" : "↓"}`
												: `${f.field} (${f.direction})`,
										)
										.join(", ")}
								</Box>
							),
						},
						{
							id: "properties",
							header: "Properties",
							cell: (ix) => (
								<SpaceBetween direction="horizontal" size="xxs">
									{indexProperties(ix).map((p) => (
										<Badge key={p}>{p}</Badge>
									))}
								</SpaceBetween>
							),
						},
						{
							id: "partial",
							header: "Only documents matching",
							cell: (ix) =>
								ix.partialFilter ? (
									<Box variant="code">{ix.partialFilter}</Box>
								) : (
									"-"
								),
						},
						{ id: "size", header: "Size", cell: (ix) => formatBytes(ix.size) },
					]}
				/>
			)}

			{!isView && collection.type !== "timeseries" && (
				<Container
					header={
						<Header
							variant="h2"
							description="Rules new and updated documents must follow."
							actions={
								canWrite && (
									<Button onClick={() => setValidationModal(true)}>
										Edit rules
									</Button>
								)
							}
						>
							Validation
						</Header>
					}
				>
					{collection.validator && collection.validator !== "{}" ? (
						<SpaceBetween size="s">
							<KeyValuePairs
								columns={2}
								items={[
									{
										label: "Level",
										value: collection.validationLevel ?? "strict",
									},
									{
										label: "When a document breaks the rules",
										value:
											collection.validationAction === "warn"
												? "Accept it and log a warning"
												: "Reject it",
									},
								]}
							/>
							<CodeEditor
								language="json"
								value={JSON.stringify(
									JSON.parse(collection.validator),
									null,
									2,
								)}
								disabled
								wrapperClassName="h-56"
							/>
						</SpaceBetween>
					) : (
						<Box color="text-body-secondary">
							No rules: any document can be stored.
						</Box>
					)}
				</Container>
			)}

			<IndexModal
				collection={ref}
				visible={indexModal}
				onDismiss={() => setIndexModal(false)}
				fieldOptions={fieldPaths}
			/>
			<ValidationModal
				collection={collection}
				visible={validationModal}
				onDismiss={() => setValidationModal(false)}
			/>
			<RunScriptModal
				visible={!!script}
				onDismiss={() => setScript(null)}
				header={script?.header ?? ""}
				confirmLabel={script?.confirmLabel}
				successMessage={script?.successMessage}
				danger={script?.danger}
				script={script?.script ?? ""}
				onDone={() => setSelectedIndex([])}
			/>
		</SpaceBetween>
	);
};
