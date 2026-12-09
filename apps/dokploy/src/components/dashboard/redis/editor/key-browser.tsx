import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Icon from "@cloudscape-design/components/icon";
import Input from "@cloudscape-design/components/input";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import Toggle from "@cloudscape-design/components/toggle";
import TreeView from "@cloudscape-design/components/tree-view";
import { colorTextBodySecondary } from "@cloudscape-design/design-tokens";
import { Folder, KeyRound } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "~/utils/api";
import { type KeyAction, KeyActionModal } from "./key-actions";
import {
	formatArg,
	formatTtl,
	KEY_TYPES,
	keyId,
	keyLabel,
	lengthLabel,
	type RedisKeySummary,
	type RedisText,
	typeLabel,
} from "./redis-code";
import { useRedisEditor } from "./redis-context";

const SEPARATOR = ":";

type Node =
	| {
			kind: "folder";
			id: string;
			name: string;
			children: Node[];
			keys: RedisText[];
	  }
	| { kind: "key"; id: string; name: string; summary: RedisKeySummary };

const buildTree = (keys: RedisKeySummary[], grouped: boolean): Node[] => {
	const root: Node[] = [];
	const folders = new Map<string, Extract<Node, { kind: "folder" }>>();
	const sorted = [...keys].sort((a, b) => a.key.v.localeCompare(b.key.v));
	for (const summary of sorted) {
		const parts =
			grouped && !summary.key.b
				? summary.key.v.split(SEPARATOR)
				: [summary.key.v];
		let level = root;
		let path = "";
		for (const part of parts.slice(0, -1)) {
			path = path ? `${path}${SEPARATOR}${part}` : part;
			let folder = folders.get(path);
			if (!folder) {
				folder = {
					kind: "folder",
					id: `folder:${path}`,
					name: part === "" ? "(empty)" : part,
					children: [],
					keys: [],
				};
				folders.set(path, folder);
				level.push(folder);
			}
			folder.keys.push(summary.key);
			level = folder.children;
		}
		level.push({
			kind: "key",
			id: `key:${keyId(summary.key)}`,
			name: parts[parts.length - 1] ?? summary.key.v,
			summary,
		});
	}
	const order = (nodes: Node[]) => {
		nodes.sort((a, b) =>
			a.kind !== b.kind
				? a.kind === "folder"
					? -1
					: 1
				: a.name.localeCompare(b.name),
		);
		for (const n of nodes) if (n.kind === "folder") order(n.children);
	};
	order(root);
	return root;
};

const TYPE_COLOR: Record<string, string> = {
	string: "#2563eb",
	hash: "#7c3aed",
	list: "#0d9488",
	set: "#d97706",
	zset: "#db2777",
	stream: "#059669",
	"ReJSON-RL": "#4f46e5",
};

const TypeBadge = ({ type }: { type: string }) => (
	<span
		title={typeLabel(type)}
		style={{
			display: "inline-block",
			minWidth: 34,
			padding: "0 4px",
			borderRadius: 4,
			fontSize: 10,
			fontWeight: 700,
			lineHeight: "16px",
			textAlign: "center",
			color: "#fff",
			background: TYPE_COLOR[type] ?? "#6b7280",
		}}
	>
		{type === "ReJSON-RL"
			? "JSON"
			: type === "zset"
				? "ZSET"
				: type.slice(0, 6).toUpperCase()}
	</span>
);

export const KeyBrowser = () => {
	const {
		redisId,
		db,
		selectDb,
		overview,
		canWrite,
		selectedKey,
		selectKey,
		keysVersion,
		openInConsole,
	} = useRedisEditor();
	const [patternDraft, setPatternDraft] = useState("");
	const [pattern, setPattern] = useState("*");
	const [type, setType] = useState("");
	const [grouped, setGrouped] = useState(true);
	const [expanded, setExpanded] = useState<string[]>([]);
	const [action, setAction] = useState<KeyAction | null>(null);

	const keys = api.redisEditor.keys.useInfiniteQuery(
		{ redisId, db, pattern, type, count: 500 },
		{
			initialCursor: "0",
			getNextPageParam: (last) =>
				last.cursor === "0" ? undefined : last.cursor,
			refetchOnWindowFocus: false,
			retry: false,
		},
	);

	const firstVersion = useRef(keysVersion);
	useEffect(() => {
		if (keysVersion !== firstVersion.current) void keys.refetch();
	}, [keysVersion]);

	const loaded = useMemo(() => {
		const seen = new Set<string>();
		const list: RedisKeySummary[] = [];
		for (const page of keys.data?.pages ?? []) {
			for (const k of page.keys) {
				const id = keyId(k.key);
				if (seen.has(id)) continue;
				seen.add(id);
				list.push(k);
			}
		}
		return list;
	}, [keys.data]);

	const tree = useMemo(() => buildTree(loaded, grouped), [loaded, grouped]);
	const scanned = (keys.data?.pages ?? []).reduce((n, p) => n + p.scanned, 0);
	const total = overview?.keyspace.find((k) => k.db === db)?.keys ?? 0;
	const searching = pattern !== "*" || type !== "";

	const dbOptions = Array.from(
		{ length: overview?.databases ?? 16 },
		(_, i) => {
			const stats = overview?.keyspace.find((k) => k.db === i);
			return {
				value: String(i),
				label: `Database ${i}`,
				description: stats ? `${stats.keys.toLocaleString()} keys` : "Empty",
			};
		},
	);

	const applySearch = () => {
		const text = patternDraft.trim();
		setPattern(!text ? "*" : /[*?[]/.test(text) ? text : `*${text}*`);
	};

	const keyItems = (summary: RedisKeySummary) => [
		{ id: "open", text: "Open" },
		{ id: "console", text: "Inspect in console" },
		...(canWrite
			? [
					{ id: "rename", text: "Rename" },
					{ id: "copy", text: "Duplicate" },
					{ id: "ttl", text: summary.ttl > 0 ? "Change expiry" : "Set expiry" },
					{ id: "delete", text: "Delete" },
				]
			: []),
	];

	const onKeyAction = (summary: RedisKeySummary, id: string) => {
		const key = summary.key;
		if (id === "open") selectKey(key);
		else if (id === "console") {
			openInConsole(
				`TYPE ${formatArg(key)}\nTTL ${formatArg(key)}\nMEMORY USAGE ${formatArg(key)}\nOBJECT ENCODING ${formatArg(key)}`,
			);
		} else if (id === "rename") setAction({ type: "rename", key });
		else if (id === "copy") setAction({ type: "copy", key });
		else if (id === "ttl") setAction({ type: "ttl", key, ttl: summary.ttl });
		else if (id === "delete") setAction({ type: "delete", keys: [key] });
	};

	return (
		<div style={{ padding: "12px 12px 16px" }}>
			<SpaceBetween size="s">
				<Select
					selectedOption={
						dbOptions[db] ?? { value: String(db), label: `Database ${db}` }
					}
					options={dbOptions}
					onChange={({ detail }) =>
						selectDb(Number(detail.selectedOption.value))
					}
					ariaLabel="Database"
				/>
				<div className="flex gap-2">
					<div className="min-w-0 flex-1">
						<Input
							type="search"
							value={patternDraft}
							placeholder="Find keys (user:* or text)"
							ariaLabel="Key pattern"
							onChange={({ detail }) => {
								setPatternDraft(detail.value);
								if (!detail.value) setPattern("*");
							}}
							onKeyDown={({ detail }) => {
								if (detail.key === "Enter") applySearch();
							}}
						/>
					</div>
					<Button
						iconName="search"
						ariaLabel="Search keys"
						onClick={applySearch}
					/>
				</div>
				<Select
					selectedOption={
						type
							? { value: type, label: typeLabel(type) }
							: { value: "", label: "All types" }
					}
					options={[
						{ value: "", label: "All types" },
						...KEY_TYPES.map((t) => ({ value: t, label: typeLabel(t) })),
					]}
					onChange={({ detail }) => setType(detail.selectedOption.value ?? "")}
					ariaLabel="Key type"
				/>
				<div className="flex flex-wrap items-center justify-between gap-2">
					{canWrite ? (
						<Button
							iconName="add-plus"
							onClick={() => setAction({ type: "create" })}
						>
							Key
						</Button>
					) : (
						<span />
					)}
					<Toggle
						checked={grouped}
						onChange={({ detail }) => setGrouped(detail.checked)}
					>
						Group by ":"
					</Toggle>
				</div>
				{keys.isLoading ? (
					<Box textAlign="center" padding="l">
						<Spinner />
					</Box>
				) : keys.error ? (
					<Box color="text-status-error">{keys.error.message}</Box>
				) : tree.length === 0 ? (
					<Box color="text-body-secondary" padding={{ vertical: "s" }}>
						{keys.hasNextPage
							? "No matches yet."
							: searching
								? "No matching keys"
								: "This database is empty"}
					</Box>
				) : (
					<TreeView<Node>
						ariaLabel="Keys"
						items={tree}
						expandedItems={expanded}
						getItemId={(node) => node.id}
						getItemChildren={(node) =>
							node.kind === "folder" ? node.children : undefined
						}
						onItemToggle={({ detail }) =>
							setExpanded((ids) =>
								detail.expanded
									? [...ids, detail.id]
									: ids.filter((id) => id !== detail.id),
							)
						}
						renderItem={(node) => {
							if (node.kind === "folder") {
								return {
									icon: <Icon svg={<Folder />} />,
									content: (
										<span
											className="block min-w-0 truncate"
											title={node.id.slice(7)}
										>
											{node.name}
										</span>
									),
									secondaryContent: (
										<span
											style={{ color: colorTextBodySecondary, fontSize: 11 }}
										>
											{node.keys.length.toLocaleString()}
										</span>
									),
									announcementLabel: `Folder ${node.name}`,
									actions: canWrite ? (
										<ButtonDropdown
											variant="inline-icon"
											ariaLabel={`Actions for ${node.name}`}
											expandToViewport
											items={[
												{
													id: "delete",
													text: `Delete ${node.keys.length.toLocaleString()} loaded ${node.keys.length === 1 ? "key" : "keys"}`,
												},
											]}
											onItemClick={() =>
												setAction({ type: "delete", keys: node.keys })
											}
										/>
									) : undefined,
								};
							}
							const { summary } = node;
							const active =
								!!selectedKey &&
								selectedKey.v === summary.key.v &&
								!!selectedKey.b === !!summary.key.b;
							const detail = [
								lengthLabel(summary.type, summary.length),
								summary.ttl >= 0 ? `expires in ${formatTtl(summary.ttl)}` : "",
							]
								.filter(Boolean)
								.join(" · ");
							return {
								icon: <TypeBadge type={summary.type} />,
								content: (
									<button
										type="button"
										onClick={() => selectKey(summary.key)}
										title={`${keyLabel(summary.key)}${detail ? `\n${detail}` : ""}`}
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
										{node.name || "(empty)"}
									</button>
								),
								secondaryContent:
									summary.ttl >= 0 ? (
										<span
											style={{ color: colorTextBodySecondary, fontSize: 11 }}
										>
											<Icon svg={<KeyRound />} size="small" /> TTL{" "}
											{formatTtl(summary.ttl)}
										</span>
									) : undefined,
								announcementLabel: keyLabel(summary.key),
								actions: (
									<ButtonDropdown
										variant="inline-icon"
										ariaLabel={`Actions for ${keyLabel(summary.key)}`}
										expandToViewport
										items={keyItems(summary)}
										onItemClick={({ detail }) =>
											onKeyAction(summary, detail.id)
										}
									/>
								),
							};
						}}
					/>
				)}
				<Box variant="small" color="text-body-secondary">
					{loaded.length.toLocaleString()}{" "}
					{loaded.length === 1 ? "key" : "keys"} shown
					{!searching && total > 0 ? ` of ${total.toLocaleString()}` : ""}
					{searching && keys.hasNextPage
						? ` · looked through about ${scanned.toLocaleString()} slots`
						: ""}
				</Box>
				{keys.hasNextPage && (
					<Button
						loading={keys.isFetchingNextPage}
						onClick={() => void keys.fetchNextPage()}
					>
						Load more
					</Button>
				)}
			</SpaceBetween>
			<KeyActionModal action={action} onClose={() => setAction(null)} />
		</div>
	);
};
