import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import {
	type CellEdit,
	type CellValue,
	DataGrid,
	type GridColumn,
} from "~/components/dashboard/database/editor/data-grid";
import { download } from "~/components/dashboard/database/editor/table-data";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";
import {
	changesToCommands,
	type RedisChange,
	type RedisKeyDetail,
	type RedisText,
	sameText,
	scoreProblem,
} from "./redis-code";
import { useRedisEditor } from "./redis-context";

export type GridParams = {
	offset: number;
	limit: number;
	match: string;
};

type CollectionKind = "hash" | "list" | "set" | "zset";

type Row = { id: string; cells: RedisText[] };
type NewRow = { cells: RedisText[]; side: "left" | "right" };

const PAGE_SIZES = [100, 500, 1000, 5000];

const COLUMNS: Record<CollectionKind, GridColumn[]> = {
	hash: [
		{ key: "field", name: "Field", primaryKey: true },
		{ key: "value", name: "Value" },
	],
	list: [
		{ key: "index", name: "Index", type: "integer", readOnly: true },
		{ key: "value", name: "Value" },
	],
	set: [{ key: "member", name: "Member", primaryKey: true }],
	zset: [
		{ key: "member", name: "Member", primaryKey: true },
		{ key: "score", name: "Score", type: "double" },
	],
};

const rowsOf = (detail: RedisKeyDetail): Row[] => {
	const v = detail.value;
	switch (v.kind) {
		case "hash":
			return v.entries.map((e) => ({
				id: e.field.v,
				cells: [e.field, e.value],
			}));
		case "set":
			return v.members.map((m) => ({ id: m.v, cells: [m] }));
		case "zset":
			return v.entries.map((e) => ({
				id: e.member.v,
				cells: [e.member, { v: e.score }],
			}));
		case "list":
			return v.items.map((item, i) => ({
				id: String(v.offset + i),
				cells: [{ v: String(v.offset + i) }, item],
			}));
		default:
			return [];
	}
};

const shown = (t: RedisText | undefined): CellValue => t?.v ?? "";

export const ValueGrid = ({
	detail,
	params,
	setParams,
	reload,
	reloading,
}: {
	detail: RedisKeyDetail;
	params: GridParams;
	setParams: (next: GridParams) => void;
	reload: () => Promise<unknown>;
	reloading: boolean;
}) => {
	const { redisId, db, canWrite, setDirty, refreshKeys } = useRedisEditor();
	const kind = detail.value.kind as CollectionKind;
	const columns = COLUMNS[kind];
	const rows = useMemo(() => rowsOf(detail), [detail]);
	const existing = rows.length;
	const pagedByIndex = kind === "list" || kind === "zset";
	const cursor =
		detail.value.kind === "hash" || detail.value.kind === "set"
			? detail.value.cursor
			: "0";

	const [edits, setEdits] = useState<Map<number, (RedisText | undefined)[]>>(
		new Map(),
	);
	const [added, setAdded] = useState<NewRow[]>([]);
	const [deleted, setDeleted] = useState<Set<number>>(new Set());
	const [selectedRows, setSelectedRows] = useState<number[]>([]);
	const [matchDraft, setMatchDraft] = useState(
		params.match === "*" ? "" : params.match,
	);
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState<string | null>(null);
	const [preview, setPreview] = useState<string | null>(null);
	const apply = api.redisEditor.applyChanges.useMutation();

	const changeCount =
		[...edits.values()].filter((cells) => cells.some(Boolean)).length +
		added.length +
		deleted.size;
	const dirty = changeCount > 0;

	useEffect(() => {
		setDirty(dirty);
	}, [dirty, setDirty]);
	useEffect(() => () => setDirty(false), [setDirty]);

	const discard = () => {
		setEdits(new Map());
		setAdded([]);
		setDeleted(new Set());
		setSaveError(null);
	};

	useEffect(() => {
		discard();
	}, [detail]);

	const current = (row: number, col: number): RedisText | undefined =>
		row < existing
			? (edits.get(row)?.[col] ?? rows[row]?.cells[col])
			: added[row - existing]?.cells[col];

	const gridRows: CellValue[][] = [
		...rows.map((_, r) => columns.map((__, c) => shown(current(r, c)))),
		...added.map((row) => columns.map((_, c) => shown(row.cells[c]))),
	];

	const onEdit = (changes: CellEdit[]) => {
		const nextEdits = new Map(edits);
		const nextAdded = [...added];
		for (const { row, col, value } of changes) {
			if (columns[col]?.readOnly) continue;
			const text = value ?? "";
			if (row < existing) {
				const original = rows[row]?.cells[col];
				const cell: RedisText = original?.b
					? { v: text, b: true }
					: { v: text };
				const cells = [...(nextEdits.get(row) ?? [])];
				cells[col] = original && sameText(original, cell) ? undefined : cell;
				if (cells.some(Boolean)) nextEdits.set(row, cells);
				else nextEdits.delete(row);
			} else {
				const i = row - existing;
				while (nextAdded.length <= i) {
					nextAdded.push({
						cells: columns.map(() => ({ v: "" })),
						side: "right",
					});
				}
				const target = nextAdded[i] as NewRow;
				const cells = [...target.cells];
				cells[col] = { v: text };
				nextAdded[i] = { ...target, cells };
			}
		}
		setEdits(nextEdits);
		setAdded(nextAdded);
	};

	const addRow = (side: "left" | "right" = "right") =>
		setAdded((list) => [
			...list,
			{
				cells: columns.map((c) =>
					c.key === "score"
						? { v: "0" }
						: c.key === "index"
							? { v: "new" }
							: { v: "" },
				),
				side,
			},
		]);

	const buildChanges = (): { changes: RedisChange[]; problems: string[] } => {
		const changes: RedisChange[] = [];
		const problems: string[] = [];
		const removals: RedisChange[] = [];
		for (const row of [...deleted].sort((a, b) => a - b)) {
			const cells = rows[row]?.cells;
			if (!cells) continue;
			if (kind === "hash") {
				removals.push({
					op: "hdel",
					field: cells[0] as RedisText,
					expect: cells[1] as RedisText,
				});
			} else if (kind === "set") {
				removals.push({ op: "srem", member: cells[0] as RedisText });
			} else if (kind === "zset") {
				removals.push({ op: "zrem", member: cells[0] as RedisText });
			} else {
				removals.push({
					op: "ldel",
					index: Number(cells[0]?.v),
					expect: cells[1] as RedisText,
				});
			}
		}
		for (const [row, cellEdits] of edits) {
			if (deleted.has(row)) continue;
			const before = rows[row]?.cells;
			if (!before) continue;
			const after = before.map((c, i) => cellEdits[i] ?? c);
			if (kind === "hash") {
				const [field, value] = after as [RedisText, RedisText];
				if (!field.v)
					problems.push(`Row ${row + 1}: the field name can't be empty`);
				if (cellEdits[0]) {
					changes.push({
						op: "hdel",
						field: before[0] as RedisText,
						expect: before[1] as RedisText,
					});
					changes.push({ op: "hset", field, value, expect: null });
				} else {
					changes.push({
						op: "hset",
						field,
						value,
						expect: before[1] as RedisText,
					});
				}
			} else if (kind === "set") {
				changes.push({ op: "srem", member: before[0] as RedisText });
				changes.push({ op: "sadd", member: after[0] as RedisText });
			} else if (kind === "zset") {
				const [member, score] = after as [RedisText, RedisText];
				if (scoreProblem(score.v))
					problems.push(
						`Row ${row + 1}: the score "${score.v}" isn't a number`,
					);
				if (cellEdits[0]) {
					changes.push({ op: "zrem", member: before[0] as RedisText });
					changes.push({
						op: "zadd",
						member,
						score: score.v.trim(),
						expect: null,
					});
				} else {
					changes.push({
						op: "zadd",
						member,
						score: score.v.trim(),
						expect: (before[1] as RedisText).v,
					});
				}
			} else {
				changes.push({
					op: "lset",
					index: Number(before[0]?.v),
					value: after[1] as RedisText,
					expect: before[1] as RedisText,
				});
			}
		}
		added.forEach((row, i) => {
			const where = `New row ${i + 1}`;
			const [a, b] = row.cells as [RedisText, RedisText | undefined];
			if (kind === "hash") {
				if (!a.v) problems.push(`${where}: enter a field name`);
				changes.push({
					op: "hset",
					field: a,
					value: b ?? { v: "" },
					expect: null,
				});
			} else if (kind === "set") {
				changes.push({ op: "sadd", member: a });
			} else if (kind === "zset") {
				const score = b?.v ?? "0";
				if (scoreProblem(score))
					problems.push(`${where}: the score "${score}" isn't a number`);
				changes.push({
					op: "zadd",
					member: a,
					score: score.trim(),
					expect: null,
				});
			} else {
				changes.push({ op: "push", side: row.side, value: b ?? { v: "" } });
			}
		});
		return { changes: [...changes, ...removals], problems };
	};

	const save = async () => {
		const { changes, problems } = buildChanges();
		if (problems.length > 0) {
			setSaveError(problems.join("\n"));
			return;
		}
		if (changes.length === 0) return;
		setSaving(true);
		setSaveError(null);
		try {
			const result = await apply.mutateAsync({
				redisId,
				db,
				key: detail.key,
				type: detail.type,
				changes,
			});
			notify("success", {
				header: `Saved ${result.applied} ${result.applied === 1 ? "change" : "changes"}`,
			});
			discard();
			refreshKeys();
			await reload();
		} catch (e) {
			setSaveError(e instanceof Error ? e.message : String(e));
		} finally {
			setSaving(false);
		}
	};

	const selectedExisting = selectedRows.filter((r) => r < existing);
	const selectedNew = selectedRows.filter((r) => r >= existing);
	const allSelectedDeleted =
		selectedExisting.length > 0 &&
		selectedExisting.every((r) => deleted.has(r));

	const toggleDelete = () => {
		const next = new Set(deleted);
		for (const r of selectedExisting) {
			if (allSelectedDeleted) next.delete(r);
			else next.add(r);
		}
		setDeleted(next);
		if (selectedNew.length > 0) {
			const drop = new Set(selectedNew.map((r) => r - existing));
			setAdded((list) => list.filter((_, i) => !drop.has(i)));
		}
	};

	const exportJson = () => {
		const v = detail.value;
		const data =
			v.kind === "hash"
				? Object.fromEntries(v.entries.map((e) => [e.field.v, e.value.v]))
				: v.kind === "zset"
					? v.entries.map((e) => ({
							member: e.member.v,
							score: Number(e.score),
						}))
					: v.kind === "set"
						? v.members.map((m) => m.v)
						: v.kind === "list"
							? v.items.map((m) => m.v)
							: null;
		download(
			`${detail.key.v.replace(/[^\w.-]+/g, "_")}.json`,
			JSON.stringify(data, null, 2),
			"application/json",
		);
	};

	const hasBinary = rows.some((r) => r.cells.some((c) => c.b));
	const scanComplete = cursor === "0";
	const total = detail.length;
	const pagesCount = Math.max(1, Math.ceil(total / params.limit));
	const page = Math.floor(params.offset / params.limit) + 1;
	const filtered = params.match !== "*";

	const applyMatch = () => {
		const text = matchDraft.trim();
		setParams({
			...params,
			match: !text ? "*" : /[*?[]/.test(text) ? text : `*${text}*`,
		});
	};

	const unit =
		kind === "hash" ? "fields" : kind === "list" ? "items" : "members";

	return (
		<SpaceBetween size="s">
			<div className="flex flex-wrap items-center justify-between gap-2">
				{kind === "hash" || kind === "set" ? (
					<div className="flex min-w-0 flex-1 gap-2" style={{ maxWidth: 520 }}>
						<div className="min-w-0 flex-1">
							<Input
								type="search"
								value={matchDraft}
								placeholder={`Find ${unit} (text or pattern)`}
								disabled={dirty}
								ariaLabel={`Find ${unit}`}
								onChange={({ detail: d }) => {
									setMatchDraft(d.value);
									if (!d.value && filtered)
										setParams({ ...params, match: "*" });
								}}
								onKeyDown={({ detail: d }) => {
									if (d.key === "Enter") applyMatch();
								}}
							/>
						</div>
						<Button disabled={dirty} onClick={applyMatch}>
							Find
						</Button>
					</div>
				) : (
					<span />
				)}
				<SpaceBetween direction="horizontal" size="xs">
					<Button
						iconName="download"
						onClick={exportJson}
						disabled={existing === 0}
					>
						Export
					</Button>
					{canWrite && (
						<>
							{kind === "list" && (
								<Button iconName="add-plus" onClick={() => addRow("left")}>
									Add to start
								</Button>
							)}
							<Button iconName="add-plus" onClick={() => addRow("right")}>
								{kind === "list"
									? "Add to end"
									: kind === "hash"
										? "Add field"
										: "Add member"}
							</Button>
							<Button
								iconName={allSelectedDeleted ? "undo" : "remove"}
								disabled={selectedRows.length === 0}
								onClick={toggleDelete}
							>
								{allSelectedDeleted
									? "Restore"
									: `Delete${selectedRows.length > 1 ? ` (${selectedRows.length})` : ""}`}
							</Button>
							<Button disabled={!dirty} onClick={discard}>
								Discard
							</Button>
							<Button
								disabled={!dirty}
								onClick={() => {
									const { changes } = buildChanges();
									setPreview(changesToCommands(detail.key, changes));
								}}
							>
								Preview
							</Button>
							<Button
								variant="primary"
								disabled={!dirty}
								loading={saving}
								onClick={save}
							>
								{dirty
									? `Save ${changeCount} ${changeCount === 1 ? "change" : "changes"}`
									: "Save"}
							</Button>
						</>
					)}
				</SpaceBetween>
			</div>

			{saveError && (
				<Alert
					type="error"
					header="Nothing was saved"
					dismissible
					onDismiss={() => setSaveError(null)}
				>
					<span style={{ whiteSpace: "pre-wrap" }}>{saveError}</span>
				</Alert>
			)}
			{hasBinary && (
				<Alert type="info">
					Some values aren't text. They're shown the way redis-cli prints them (
					<Box variant="code">\xff</Box> is one byte), and edits to them are
					read the same way.
				</Alert>
			)}

			<DataGrid
				columns={columns}
				rows={gridRows}
				readOnly={!canWrite}
				onEdit={canWrite ? onEdit : undefined}
				rowState={(r) =>
					r >= existing ? "new" : deleted.has(r) ? "deleted" : undefined
				}
				isDirty={(r, c) => (r < existing ? !!edits.get(r)?.[c] : true)}
				onSelectedRowsChange={setSelectedRows}
				rowNumberOffset={pagedByIndex ? params.offset : 0}
				loading={reloading && existing === 0}
				height="calc(100vh - 500px)"
				empty={
					<Box textAlign="center" padding="l" color="text-body-secondary">
						{filtered ? `No ${unit} match.` : `No ${unit}.`}
					</Box>
				}
			/>

			<div className="flex flex-wrap items-center justify-between gap-2">
				<Box variant="small" color="text-body-secondary">
					{dirty
						? "Save or discard your changes to load other items."
						: kind === "list"
							? "Edits check that each item still holds the value you loaded, so changes made by someone else aren't overwritten."
							: pagedByIndex
								? "Sorted by score. Edit a score to move a member."
								: scanComplete
									? `${existing.toLocaleString()} of ${total.toLocaleString()} ${unit}${filtered ? " match" : ""}.`
									: `Showing the first ${existing.toLocaleString()} ${unit} found.`}
				</Box>
				<div className="flex items-center gap-3">
					<Select
						selectedOption={{
							value: String(params.limit),
							label: `${params.limit} per page`,
						}}
						options={PAGE_SIZES.map((n) => ({
							value: String(n),
							label: `${n} per page`,
						}))}
						disabled={dirty}
						onChange={({ detail: d }) =>
							setParams({
								...params,
								offset: 0,
								limit: Number(d.selectedOption.value),
							})
						}
					/>
					{pagedByIndex ? (
						<Pagination
							currentPageIndex={page}
							pagesCount={pagesCount}
							disabled={dirty}
							onChange={({ detail: d }) =>
								setParams({
									...params,
									offset: (d.currentPageIndex - 1) * params.limit,
								})
							}
						/>
					) : (
						!scanComplete && (
							<Button
								disabled={dirty || params.limit >= 10_000}
								onClick={() =>
									setParams({
										...params,
										limit: Math.min(10_000, params.limit * 2),
									})
								}
							>
								Load more
							</Button>
						)
					)}
				</div>
			</div>

			<Modal
				visible={preview !== null}
				onDismiss={() => setPreview(null)}
				header="What saving will do"
				size="large"
				footer={
					<ModalFooter onCancel={() => setPreview(null)} cancelLabel="Close" />
				}
			>
				<SpaceBetween size="s">
					<Box variant="p" color="text-body-secondary">
						The changes run together in one Lua script. It first checks that
						every value you changed still holds what you loaded; if anything
						differs, nothing is saved. The key's expiry is kept.
					</Box>
					<CodeEditor
						language="shell"
						value={preview ?? ""}
						editable={false}
						wrapperClassName="h-64"
						lineWrapping
					/>
				</SpaceBetween>
			</Modal>
		</SpaceBetween>
	);
};
