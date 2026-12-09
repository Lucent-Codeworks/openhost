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
import { Database, Eye, FileStack } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
	type CollectionAction,
	CollectionActionModal,
} from "./collection-actions";
import { collectionExpr, type MongoCollection } from "./mongo-code";
import { useMongoEditor } from "./mongo-context";

type Node =
	| { kind: "database"; id: string; name: string; children: Node[] }
	| { kind: "collection"; id: string; collection: MongoCollection };

const compact = (n: number) =>
	n >= 1_000_000
		? `${(n / 1_000_000).toFixed(1)}M`
		: n >= 1000
			? `${(n / 1000).toFixed(1)}k`
			: String(n);

export const CollectionTree = () => {
	const {
		catalog,
		catalogLoading,
		collection,
		database,
		selectCollection,
		selectDatabase,
		canWrite,
		openInShell,
	} = useMongoEditor();
	const [filter, setFilter] = useState("");
	const [expanded, setExpanded] = useState<string[]>([]);
	const [action, setAction] = useState<CollectionAction | null>(null);

	useEffect(() => {
		const open = collection?.database ?? database;
		if (!open) return;
		setExpanded((ids) =>
			ids.includes(`db:${open}`) ? ids : [...ids, `db:${open}`],
		);
	}, [collection?.database, database]);

	const nodes = useMemo<Node[]>(() => {
		if (!catalog) return [];
		const q = filter.trim().toLowerCase();
		return catalog.databases
			.map((d) => ({
				kind: "database" as const,
				id: `db:${d.name}`,
				name: d.name,
				children: catalog.collections
					.filter(
						(c) =>
							c.database === d.name && (!q || c.name.toLowerCase().includes(q)),
					)
					.sort((a, b) => a.name.localeCompare(b.name))
					.map((c) => ({
						kind: "collection" as const,
						id: `coll:${c.database}.${c.name}`,
						collection: c,
					})),
			}))
			.filter((d) => !q || d.children.length > 0);
	}, [catalog, filter]);

	const expandedIds = filter.trim() ? nodes.map((n) => n.id) : expanded;

	const collectionItems = (c: MongoCollection): ButtonDropdownProps.Items => [
		{ id: "documents", text: "View documents" },
		{ id: "structure", text: "View structure" },
		{ id: "shell", text: "Query in shell" },
		...(canWrite
			? [
					{
						id: "edit",
						text: "Change",
						items: [
							...(c.type === "view"
								? []
								: [
										{ id: "rename", text: "Rename" },
										{ id: "empty", text: "Delete all documents" },
									]),
							{
								id: "drop",
								text: c.type === "view" ? "Drop view" : "Drop collection",
							},
						],
					},
				]
			: []),
	];

	const onCollectionAction = (c: MongoCollection, id: string) => {
		const ref = { database: c.database, name: c.name };
		if (id === "documents" || id === "structure") {
			selectCollection(ref, id);
		} else if (id === "shell") {
			selectDatabase(c.database);
			openInShell(`${collectionExpr(ref, c.database)}.find({}).limit(50)`);
		} else if (id === "rename") {
			setAction({ type: "renameCollection", ref });
		} else if (id === "empty") {
			setAction({ type: "emptyCollection", ref });
		} else if (id === "drop") {
			setAction({ type: "dropCollection", ref, isView: c.type === "view" });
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
					filteringPlaceholder="Find collections"
					onChange={({ detail }) => setFilter(detail.filteringText)}
				/>
				{canWrite && (
					<SpaceBetween direction="horizontal" size="xs">
						<Button
							iconName="add-plus"
							onClick={() =>
								setAction({
									type: "createCollection",
									database: collection?.database ?? database,
								})
							}
						>
							Collection
						</Button>
						<Button
							iconName="add-plus"
							onClick={() => setAction({ type: "createDatabase" })}
						>
							Database
						</Button>
					</SpaceBetween>
				)}
				{nodes.length === 0 ? (
					<Box color="text-body-secondary" padding={{ vertical: "s" }}>
						{filter ? "No matching collections" : "No databases"}
					</Box>
				) : (
					<TreeView<Node>
						ariaLabel="Databases and collections"
						items={nodes}
						expandedItems={expandedIds}
						getItemId={(node) => node.id}
						getItemChildren={(node) =>
							node.kind === "database" ? node.children : undefined
						}
						onItemToggle={({ detail }) =>
							setExpanded((ids) =>
								detail.expanded
									? [...ids, detail.id]
									: ids.filter((id) => id !== detail.id),
							)
						}
						renderItem={(node) => {
							if (node.kind === "database") {
								return {
									icon: <Icon svg={<Database />} />,
									content: (
										<button
											type="button"
											onClick={() => selectDatabase(node.name)}
											className="w-full min-w-0 truncate text-left"
											title={`Database ${node.name}`}
											style={{
												fontWeight: node.name === database ? 700 : undefined,
												background: "none",
												border: 0,
												padding: 0,
												cursor: "pointer",
												color: "inherit",
											}}
										>
											{node.name}
										</button>
									),
									secondaryContent:
										node.children.length === 0 ? "Empty" : undefined,
									announcementLabel: `Database ${node.name}`,
									actions: canWrite ? (
										<ButtonDropdown
											variant="inline-icon"
											ariaLabel={`Actions for database ${node.name}`}
											expandToViewport
											items={[
												{ id: "create", text: "Create collection" },
												{ id: "drop", text: "Drop database" },
											]}
											onItemClick={({ detail }) =>
												setAction(
													detail.id === "create"
														? { type: "createCollection", database: node.name }
														: { type: "dropDatabase", database: node.name },
												)
											}
										/>
									) : undefined,
								};
							}
							const c = node.collection;
							const active =
								collection?.database === c.database &&
								collection.name === c.name;
							return {
								icon: (
									<Icon svg={c.type === "view" ? <Eye /> : <FileStack />} />
								),
								content: (
									<button
										type="button"
										onClick={() =>
											selectCollection({ database: c.database, name: c.name })
										}
										title={`${c.type === "view" ? "View" : c.type === "timeseries" ? "Time series collection" : "Collection"}: ${c.database}.${c.name}`}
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
										{c.name}
									</button>
								),
								secondaryContent:
									c.type !== "view" && c.count > 0 ? (
										<span
											style={{ color: colorTextBodySecondary, fontSize: 11 }}
										>
											{compact(c.count)} docs
										</span>
									) : undefined,
								announcementLabel: c.name,
								actions: (
									<ButtonDropdown
										variant="inline-icon"
										ariaLabel={`Actions for ${c.name}`}
										expandToViewport
										items={collectionItems(c)}
										onItemClick={({ detail }) =>
											onCollectionAction(c, detail.id)
										}
									/>
								),
							};
						}}
					/>
				)}
			</SpaceBetween>
			<CollectionActionModal action={action} onClose={() => setAction(null)} />
		</div>
	);
};
