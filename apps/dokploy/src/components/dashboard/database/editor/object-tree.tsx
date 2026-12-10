import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown, {
	type ButtonDropdownProps,
} from "@cloudscape-design/components/button-dropdown";
import Icon from "@cloudscape-design/components/icon";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import TextFilter from "@cloudscape-design/components/text-filter";
import TreeView from "@cloudscape-design/components/tree-view";
import { colorTextBodySecondary } from "@cloudscape-design/design-tokens";
import { Eye, Layers, Table2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CreateTableModal } from "./create-table-modal";
import { useEditor } from "./editor-context";
import { type ObjectAction, ObjectActionModal } from "./object-actions";
import {
	type CatalogTable,
	columnsOf,
	isEditableKind,
	RELATION_KIND_LABEL,
	tableKey,
} from "./sql";

type Node =
	| { kind: "schema"; id: string; schema: string; children: Node[] }
	| { kind: "table"; id: string; table: CatalogTable };

const compact = (n: number) =>
	n >= 1_000_000
		? `${(n / 1_000_000).toFixed(1)}M`
		: n >= 1000
			? `${(n / 1000).toFixed(1)}k`
			: String(n);

export const ObjectTree = () => {
	const {
		catalog,
		catalogLoading,
		table,
		selectTable,
		canWrite,
		openInSqlEditor,
		dialect,
		database,
	} = useEditor();
	const noun = dialect.schemaNoun;
	const [filter, setFilter] = useState("");
	const [expanded, setExpanded] = useState<string[]>([]);
	const defaultSchema = catalog ? dialect.defaultSchema(catalog) : undefined;

	useEffect(() => {
		if (defaultSchema) {
			setExpanded((ids) =>
				ids.includes(`schema:${defaultSchema}`)
					? ids
					: [...ids, `schema:${defaultSchema}`],
			);
		}
	}, [defaultSchema]);
	const [action, setAction] = useState<ObjectAction | null>(null);
	const [createIn, setCreateIn] = useState<string | null>(null);

	useEffect(() => {
		if (table) {
			setExpanded((ids) =>
				ids.includes(`schema:${table.schema}`)
					? ids
					: [...ids, `schema:${table.schema}`],
			);
		}
	}, [table]);

	const nodes = useMemo<Node[]>(() => {
		if (!catalog) return [];
		const q = filter.trim().toLowerCase();
		return catalog.schemas
			.map((s) => ({
				kind: "schema" as const,
				id: `schema:${s.name}`,
				schema: s.name,
				children: catalog.tables
					.filter(
						(t) =>
							t.schema === s.name && (!q || t.name.toLowerCase().includes(q)),
					)
					.map((t) => ({
						kind: "table" as const,
						id: `table:${tableKey(t)}`,
						table: t,
					})),
			}))
			.filter((s) => !q || s.children.length > 0);
	}, [catalog, filter]);

	const expandedIds = filter.trim() ? nodes.map((n) => n.id) : expanded;

	const tableItems = (t: CatalogTable): ButtonDropdownProps.Items => [
		{ id: "data", text: "View data" },
		{ id: "structure", text: "View structure" },
		{ id: "select", text: "Query in SQL editor" },
		...(canWrite
			? [
					{
						id: "edit",
						text: "Change",
						items: [
							{ id: "rename", text: "Rename" },
							...(isEditableKind(t.kind) || dialect.supportsViewComments
								? [{ id: "comment", text: "Edit description" }]
								: []),
							...(isEditableKind(t.kind)
								? [{ id: "truncate", text: "Delete all rows" }]
								: []),
							...(t.kind === "m"
								? [{ id: "refresh", text: "Refresh materialized view" }]
								: []),
							{
								id: "drop",
								text: `Drop ${RELATION_KIND_LABEL[t.kind]?.toLowerCase() ?? "table"}`,
							},
						],
					},
				]
			: []),
	];

	const onTableAction = (t: CatalogTable, id: string) => {
		const ref = { schema: t.schema, name: t.name };
		if (id === "data" || id === "structure") selectTable(ref, id);
		else if (id === "select") {
			const cols = columnsOf(catalog, ref)
				.map((c) => dialect.prettyIdent(c.name))
				.join(", ");
			openInSqlEditor(
				`SELECT ${cols || "*"}\nFROM ${dialect.prettyQualified(ref)}\nLIMIT 100;`,
			);
		} else if (id === "rename") {
			setAction({ type: "renameTable", table: ref, kind: t.kind });
		} else if (id === "comment") {
			setAction({
				type: "commentTable",
				table: ref,
				kind: t.kind,
				comment: t.comment ?? "",
			});
		} else if (id === "truncate")
			setAction({ type: "truncateTable", table: ref });
		else if (id === "drop")
			setAction({ type: "dropTable", table: ref, kind: t.kind });
		else if (id === "refresh") {
			openInSqlEditor(
				`REFRESH MATERIALIZED VIEW ${dialect.prettyQualified(ref)};`,
			);
		}
	};

	if (catalogLoading && !catalog) {
		return (
			<Box textAlign="center" padding="l">
				<Spinner />
			</Box>
		);
	}

	return (
		<div style={{ padding: "12px 12px 16px" }}>
			<SpaceBetween size="s">
				<TextFilter
					filteringText={filter}
					filteringPlaceholder="Find tables"
					onChange={({ detail }) => setFilter(detail.filteringText)}
				/>
				{canWrite && (
					<SpaceBetween direction="horizontal" size="xs">
						<Button iconName="add-plus" onClick={() => setCreateIn("")}>
							Table
						</Button>
						<Button
							iconName="add-plus"
							onClick={() => setAction({ type: "createSchema" })}
						>
							{noun[0]?.toUpperCase() + noun.slice(1)}
						</Button>
					</SpaceBetween>
				)}
				{nodes.length === 0 ? (
					<Box color="text-body-secondary" padding={{ vertical: "s" }}>
						{filter ? "No matching tables" : `No ${noun}s`}
					</Box>
				) : (
					<TreeView<Node>
						ariaLabel={`${noun}s and tables`}
						items={nodes}
						expandedItems={expandedIds}
						getItemId={(node) => node.id}
						getItemChildren={(node) =>
							node.kind === "schema" ? node.children : undefined
						}
						onItemToggle={({ detail }) =>
							setExpanded((ids) =>
								detail.expanded
									? [...ids, detail.id]
									: ids.filter((id) => id !== detail.id),
							)
						}
						renderItem={(node) => {
							if (node.kind === "schema") {
								return {
									icon: <Icon svg={<Layers />} />,
									content: node.schema,
									secondaryContent:
										node.children.length === 0 ? "Empty" : undefined,
									announcementLabel: `${noun} ${node.schema}`,
									actions: canWrite ? (
										<ButtonDropdown
											variant="inline-icon"
											ariaLabel={`Actions for ${noun} ${node.schema}`}
											expandToViewport
											items={[
												{ id: "create", text: "Create table" },
												{
													id: "drop",
													text: `Drop ${noun}`,
													disabled:
														dialect.schemasAreDatabases &&
														node.schema === database,
													disabledReason:
														"The editor connects through this database.",
												},
											]}
											onItemClick={({ detail }) =>
												detail.id === "create"
													? setCreateIn(node.schema)
													: setAction({
															type: "dropSchema",
															schema: node.schema,
														})
											}
										/>
									) : undefined,
								};
							}
							const t = node.table;
							const active =
								table?.schema === t.schema && table.name === t.name;
							const isView = t.kind === "v" || t.kind === "m";
							return {
								icon: <Icon svg={isView ? <Eye /> : <Table2 />} />,
								content: (
									<button
										type="button"
										onClick={() =>
											selectTable({ schema: t.schema, name: t.name })
										}
										title={`${RELATION_KIND_LABEL[t.kind]}: ${t.schema}.${t.name}${t.comment ? `\n${t.comment}` : ""}`}
										className="w-full min-w-0 truncate text-left"
										style={{
											fontWeight: active ? 700 : undefined,
											background: "none",
											border: 0,
											padding: 0,
											cursor: "pointer",
											color: "inherit",
										}}
									>
										{t.name}
									</button>
								),
								secondaryContent:
									isEditableKind(t.kind) && t.estimate > 0 ? (
										<span
											style={{ color: colorTextBodySecondary, fontSize: 11 }}
										>
											~{compact(t.estimate)} rows
										</span>
									) : undefined,
								announcementLabel: t.name,
								actions: (
									<ButtonDropdown
										variant="inline-icon"
										ariaLabel={`Actions for ${t.name}`}
										expandToViewport
										items={tableItems(t)}
										onItemClick={({ detail }) => onTableAction(t, detail.id)}
									/>
								),
							};
						}}
					/>
				)}
			</SpaceBetween>
			<ObjectActionModal action={action} onClose={() => setAction(null)} />
			<CreateTableModal
				visible={createIn !== null}
				initialSchema={createIn || undefined}
				onDismiss={() => setCreateIn(null)}
			/>
		</div>
	);
};
