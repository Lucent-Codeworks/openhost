import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Icon from "@cloudscape-design/components/icon";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { CodeEditor } from "~/components/shared/code-editor";
import { useEditor } from "./editor-context";
import { type ObjectAction, ObjectActionModal } from "./object-actions";
import { RunSqlModal } from "./run-sql-modal";
import {
	type CatalogColumn,
	type CatalogConstraint,
	type CatalogIndex,
	type CatalogTable,
	columnsOf,
	constraintsOf,
	formatBytes,
	indexesOf,
	isEditableKind,
	prettyIdent,
	prettyQualified,
	primaryKeyOf,
	RELATION_KIND_LABEL,
} from "./sql";
import { ColumnModal, ConstraintModal, IndexModal } from "./structure-modals";

const CONSTRAINT_LABEL: Record<string, string> = {
	p: "Primary key",
	f: "Foreign key",
	u: "Unique",
	c: "Check",
	x: "Exclusion",
	t: "Trigger",
	n: "Not null",
};

type Drop =
	| { kind: "column"; column: CatalogColumn }
	| { kind: "constraint"; constraint: CatalogConstraint }
	| { kind: "index"; index: CatalogIndex };

export const TableStructure = ({ table }: { table: CatalogTable }) => {
	const { catalog, canWrite, openInSqlEditor } = useEditor();
	const ref = { schema: table.schema, name: table.name };
	const columns = columnsOf(catalog, ref);
	const constraints = constraintsOf(catalog, ref).filter((c) => c.type !== "n");
	const indexes = indexesOf(catalog, ref);
	const primaryKey = primaryKeyOf(catalog, ref);
	const editable = canWrite && isEditableKind(table.kind);
	const isView = table.kind === "v" || table.kind === "m";

	const [selectedColumn, setSelectedColumn] = useState<CatalogColumn[]>([]);
	const [selectedConstraint, setSelectedConstraint] = useState<
		CatalogConstraint[]
	>([]);
	const [selectedIndex, setSelectedIndex] = useState<CatalogIndex[]>([]);
	const [columnModal, setColumnModal] = useState<"add" | "edit" | null>(null);
	const [constraintModal, setConstraintModal] = useState(false);
	const [indexModal, setIndexModal] = useState(false);
	const [drop, setDrop] = useState<Drop | null>(null);
	const [action, setAction] = useState<ObjectAction | null>(null);

	const t = prettyQualified(ref);
	const dropSql = !drop
		? ""
		: drop.kind === "column"
			? `ALTER TABLE ${t} DROP COLUMN ${prettyIdent(drop.column.name)};`
			: drop.kind === "constraint"
				? `ALTER TABLE ${t} DROP CONSTRAINT ${prettyIdent(drop.constraint.name)};`
				: `DROP INDEX ${prettyIdent(drop.index.schema)}.${prettyIdent(drop.index.name)};`;
	const dropName =
		drop?.kind === "column"
			? drop.column.name
			: drop?.kind === "constraint"
				? drop.constraint.name
				: drop?.index.name;

	const viewSql = isView
		? `CREATE OR REPLACE ${table.kind === "m" ? "MATERIALIZED VIEW" : "VIEW"} ${t} AS\n${table.definition ?? ""}`
		: "";

	return (
		<SpaceBetween size="l">
			<Container
				header={
					<Header
						variant="h2"
						description={table.comment ?? undefined}
						actions={
							canWrite && (
								<ButtonDropdown
									items={[
										{ id: "rename", text: "Rename" },
										{ id: "comment", text: "Edit description" },
										...(isEditableKind(table.kind)
											? [{ id: "truncate", text: "Delete all rows" }]
											: []),
										{ id: "drop", text: "Drop" },
									]}
									onItemClick={({ detail }) => {
										if (detail.id === "rename") {
											setAction({
												type: "renameTable",
												table: ref,
												kind: table.kind,
											});
										} else if (detail.id === "comment") {
											setAction({
												type: "commentTable",
												table: ref,
												kind: table.kind,
												comment: table.comment ?? "",
											});
										} else if (detail.id === "truncate") {
											setAction({ type: "truncateTable", table: ref });
										} else {
											setAction({
												type: "dropTable",
												table: ref,
												kind: table.kind,
											});
										}
									}}
								>
									Actions
								</ButtonDropdown>
							)
						}
					>
						{table.name}
					</Header>
				}
			>
				<KeyValuePairs
					columns={4}
					items={[
						{
							label: "Type",
							value: RELATION_KIND_LABEL[table.kind] ?? table.kind,
						},
						{ label: "Schema", value: table.schema },
						{
							label: "Estimated rows",
							value: isEditableKind(table.kind)
								? table.estimate.toLocaleString()
								: "-",
						},
						{ label: "Size on disk", value: formatBytes(table.size) },
						{
							label: "Primary key",
							value:
								primaryKey.length > 0 ? (
									primaryKey.join(", ")
								) : isEditableKind(table.kind) ? (
									<StatusIndicator type="warning">None</StatusIndicator>
								) : (
									"-"
								),
						},
					]}
				/>
			</Container>

			<Table
				variant="container"
				items={columns}
				trackBy="name"
				selectionType={editable ? "single" : undefined}
				selectedItems={selectedColumn}
				onSelectionChange={({ detail }) =>
					setSelectedColumn(detail.selectedItems)
				}
				header={
					<Header
						variant="h2"
						counter={`(${columns.length})`}
						actions={
							editable && (
								<SpaceBetween direction="horizontal" size="xs">
									<Button
										disabled={selectedColumn.length === 0}
										onClick={() => {
											const column = selectedColumn[0];
											if (column) setDrop({ kind: "column", column });
										}}
									>
										Drop
									</Button>
									<Button
										disabled={selectedColumn.length === 0}
										onClick={() => setColumnModal("edit")}
									>
										Edit
									</Button>
									<Button onClick={() => setColumnModal("add")}>
										Add column
									</Button>
								</SpaceBetween>
							)
						}
					>
						Columns
					</Header>
				}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						cell: (c) => (
							<span className="inline-flex items-center gap-1">
								{primaryKey.includes(c.name) && (
									<Icon name="key" size="small" />
								)}
								<b>{c.name}</b>
							</span>
						),
					},
					{
						id: "type",
						header: "Type",
						cell: (c) => <Box variant="code">{c.type}</Box>,
					},
					{
						id: "nullable",
						header: "Nullable",
						cell: (c) => (c.nullable ? "Yes" : "No"),
					},
					{
						id: "default",
						header: "Default",
						cell: (c) =>
							c.identity ? (
								`Identity (${c.identity === "a" ? "always" : "by default"})`
							) : c.generated ? (
								`Generated: ${c.default ?? ""}`
							) : c.default ? (
								<Box variant="code">{c.default}</Box>
							) : (
								"-"
							),
					},
					{
						id: "comment",
						header: "Description",
						cell: (c) => c.comment ?? "-",
					},
				]}
			/>

			{isView ? (
				<Container
					header={
						<Header
							variant="h2"
							actions={
								canWrite && (
									<Button onClick={() => openInSqlEditor(viewSql)}>
										Edit in SQL editor
									</Button>
								)
							}
						>
							Definition
						</Header>
					}
				>
					<CodeEditor
						language="sql"
						value={table.definition ?? ""}
						disabled
						lineWrapping
						wrapperClassName="max-h-96"
					/>
				</Container>
			) : (
				<>
					<Table
						variant="container"
						items={constraints}
						trackBy="name"
						selectionType={editable ? "single" : undefined}
						selectedItems={selectedConstraint}
						onSelectionChange={({ detail }) =>
							setSelectedConstraint(detail.selectedItems)
						}
						empty={<Box color="text-body-secondary">No constraints</Box>}
						header={
							<Header
								variant="h2"
								counter={`(${constraints.length})`}
								description="Primary keys, foreign keys, unique and check rules."
								actions={
									editable && (
										<SpaceBetween direction="horizontal" size="xs">
											<Button
												disabled={selectedConstraint.length === 0}
												onClick={() => {
													const constraint = selectedConstraint[0];
													if (constraint)
														setDrop({ kind: "constraint", constraint });
												}}
											>
												Drop
											</Button>
											<Button onClick={() => setConstraintModal(true)}>
												Add constraint
											</Button>
										</SpaceBetween>
									)
								}
							>
								Constraints
							</Header>
						}
						columnDefinitions={[
							{ id: "name", header: "Name", cell: (c) => c.name },
							{
								id: "type",
								header: "Type",
								cell: (c) => CONSTRAINT_LABEL[c.type] ?? c.type,
							},
							{
								id: "definition",
								header: "Definition",
								cell: (c) => <Box variant="code">{c.definition}</Box>,
							},
						]}
					/>
					<Table
						variant="container"
						items={indexes}
						trackBy="name"
						selectionType={editable ? "single" : undefined}
						selectedItems={selectedIndex}
						onSelectionChange={({ detail }) =>
							setSelectedIndex(detail.selectedItems)
						}
						empty={<Box color="text-body-secondary">No indexes</Box>}
						header={
							<Header
								variant="h2"
								counter={`(${indexes.length})`}
								actions={
									editable && (
										<SpaceBetween direction="horizontal" size="xs">
											<Button
												disabled={
													selectedIndex.length === 0 ||
													!!selectedIndex[0]?.primary
												}
												onClick={() => {
													const index = selectedIndex[0];
													if (index) setDrop({ kind: "index", index });
												}}
											>
												Drop
											</Button>
											<Button onClick={() => setIndexModal(true)}>
												Create index
											</Button>
										</SpaceBetween>
									)
								}
							>
								Indexes
							</Header>
						}
						columnDefinitions={[
							{ id: "name", header: "Name", cell: (i) => i.name },
							{
								id: "kind",
								header: "Kind",
								cell: (i) =>
									i.primary ? "Primary key" : i.unique ? "Unique" : "Index",
							},
							{
								id: "definition",
								header: "Definition",
								cell: (i) => <Box variant="code">{i.definition}</Box>,
							},
							{ id: "size", header: "Size", cell: (i) => formatBytes(i.size) },
						]}
					/>
				</>
			)}

			<ColumnModal
				table={ref}
				column={columnModal === "edit" ? selectedColumn[0] : undefined}
				visible={columnModal !== null}
				onDismiss={() => {
					setColumnModal(null);
					setSelectedColumn([]);
				}}
			/>
			<ConstraintModal
				table={ref}
				visible={constraintModal}
				onDismiss={() => setConstraintModal(false)}
			/>
			<IndexModal
				table={ref}
				visible={indexModal}
				onDismiss={() => setIndexModal(false)}
			/>
			<RunSqlModal
				visible={!!drop}
				danger
				onDismiss={() => setDrop(null)}
				header={`Drop ${drop?.kind ?? ""} ${dropName ?? ""}`}
				confirmLabel={`Drop ${drop?.kind ?? ""}`}
				successMessage={`Dropped ${dropName ?? ""}`}
				onDone={() => {
					setSelectedColumn([]);
					setSelectedConstraint([]);
					setSelectedIndex([]);
				}}
				description={
					drop?.kind === "column"
						? "The column and all of its values are deleted."
						: undefined
				}
				sql={dropSql}
			/>
			<ObjectActionModal action={action} onClose={() => setAction(null)} />
		</SpaceBetween>
	);
};
