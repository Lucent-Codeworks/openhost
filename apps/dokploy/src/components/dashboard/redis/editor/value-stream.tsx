import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import {
	type CellValue,
	DataGrid,
	type GridColumn,
} from "~/components/dashboard/database/editor/data-grid";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";
import type { RedisKeyDetail, RedisKeyValue, RedisText } from "./redis-code";
import { useRedisEditor } from "./redis-context";

type Entry = Extract<RedisKeyValue, { kind: "stream" }>["entries"][number];

const PAGE = 200;

const idTime = (id: string) => {
	const ms = Number(id.split("-")[0]);
	return Number.isFinite(ms) ? new Date(ms).toLocaleString() : "";
};

/** Stream entries, newest first. Entries can be added and deleted but not changed. */
export const ValueStream = ({
	detail,
	reload,
}: {
	detail: RedisKeyDetail;
	reload: () => Promise<unknown>;
}) => {
	const { redisId, db, canWrite, refreshKeys } = useRedisEditor();
	const utils = api.useUtils();
	const apply = api.redisEditor.applyChanges.useMutation();
	const first = detail.value.kind === "stream" ? detail.value : null;

	const [entries, setEntries] = useState<Entry[]>(first?.entries ?? []);
	const [next, setNext] = useState<string | null>(first?.next ?? null);
	const [loadingMore, setLoadingMore] = useState(false);
	const [selectedRows, setSelectedRows] = useState<number[]>([]);
	const [error, setError] = useState<string | null>(null);
	const [adding, setAdding] = useState(false);
	const [newId, setNewId] = useState("*");
	const [pairs, setPairs] = useState<[string, string][]>([["", ""]]);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		setEntries(first?.entries ?? []);
		setNext(first?.next ?? null);
	}, [first]);

	const fields = useMemo(() => {
		const names: string[] = [];
		for (const e of entries) {
			for (const [f] of e.fields) if (!names.includes(f.v)) names.push(f.v);
		}
		return names;
	}, [entries]);

	const columns: GridColumn[] = [
		{ key: "__id", name: "ID", primaryKey: true, readOnly: true },
		{ key: "__time", name: "Added", readOnly: true },
		...fields.map((f) => ({ key: `f:${f}`, name: f, readOnly: true })),
	];

	const rows: CellValue[][] = entries.map((e) => [
		e.id,
		idTime(e.id),
		...fields.map((f) => {
			const hit = e.fields.find(([name]) => name.v === f);
			return hit ? hit[1].v : undefined;
		}),
	]);

	const loadMore = async () => {
		if (!next) return;
		setLoadingMore(true);
		try {
			const page = await utils.redisEditor.key.fetch({
				redisId,
				db,
				key: detail.key,
				cursor: next,
				limit: PAGE,
			});
			if (page.value.kind === "stream") {
				const more = page.value.entries;
				setEntries((list) => [...list, ...more]);
				setNext(page.value.next);
			}
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setLoadingMore(false);
		}
	};

	const run = async (
		changes: Parameters<typeof apply.mutateAsync>[0]["changes"],
		message: string,
	) => {
		setBusy(true);
		setError(null);
		try {
			await apply.mutateAsync({
				redisId,
				db,
				key: detail.key,
				type: "stream",
				changes,
			});
			notify("success", { header: message });
			refreshKeys();
			await reload();
			return true;
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
			return false;
		} finally {
			setBusy(false);
		}
	};

	const removeSelected = () => {
		const ids = selectedRows
			.map((r) => entries[r]?.id)
			.filter((id): id is string => !!id);
		if (ids.length === 0) return;
		void run(
			ids.map((id) => ({ op: "xdel" as const, id })),
			`Deleted ${ids.length} ${ids.length === 1 ? "entry" : "entries"}`,
		);
	};

	const filledPairs = pairs.filter(([f]) => f !== "");
	const idProblem = /^(\*|\d+(-(\d+|\*))?)$/.test(newId.trim())
		? null
		: "Use * for an automatic ID, or <milliseconds>-<sequence>.";

	return (
		<SpaceBetween size="s">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<Box variant="small" color="text-body-secondary">
					Newest first. Stream entries can't be changed, only added or deleted.
				</Box>
				{canWrite && (
					<SpaceBetween direction="horizontal" size="xs">
						<Button
							iconName="remove"
							disabled={selectedRows.length === 0}
							loading={busy}
							onClick={removeSelected}
						>
							{`Delete${selectedRows.length > 1 ? ` (${selectedRows.length})` : ""}`}
						</Button>
						<Button
							iconName="add-plus"
							variant="primary"
							onClick={() => setAdding(true)}
						>
							Add entry
						</Button>
					</SpaceBetween>
				)}
			</div>
			{error && (
				<Alert type="error" dismissible onDismiss={() => setError(null)}>
					<span style={{ whiteSpace: "pre-wrap" }}>{error}</span>
				</Alert>
			)}
			<DataGrid
				columns={columns}
				rows={rows}
				readOnly
				missingLabel="—"
				onSelectedRowsChange={setSelectedRows}
				height="calc(100vh - 470px)"
				empty={
					<Box textAlign="center" padding="l" color="text-body-secondary">
						This stream has no entries.
					</Box>
				}
			/>
			<div className="flex items-center justify-between gap-2">
				<Box variant="small" color="text-body-secondary">
					{entries.length.toLocaleString()} of {detail.length.toLocaleString()}{" "}
					entries loaded
				</Box>
				{next && (
					<Button loading={loadingMore} onClick={() => void loadMore()}>
						Load older entries
					</Button>
				)}
			</div>
			<Modal
				visible={adding}
				onDismiss={() => setAdding(false)}
				header="Add entry"
				footer={
					<ModalFooter
						onCancel={() => setAdding(false)}
						primaryLabel="Add entry"
						loading={busy}
						disabled={filledPairs.length === 0 || !!idProblem}
						onPrimary={async () => {
							const ok = await run(
								[
									{
										op: "xadd",
										id: newId.trim(),
										fields: filledPairs.map(
											([f, v]) => [{ v: f }, { v }] as [RedisText, RedisText],
										),
									},
								],
								"Entry added",
							);
							if (ok) {
								setAdding(false);
								setPairs([["", ""]]);
								setNewId("*");
							}
						}}
					/>
				}
			>
				<SpaceBetween size="m">
					<FormField label="ID" errorText={idProblem}>
						<Input
							value={newId}
							onChange={({ detail: d }) => setNewId(d.value)}
						/>
					</FormField>
					<FormField label="Fields" stretch>
						<SpaceBetween size="xs">
							{pairs.map(([f, v], i) => (
								<div
									key={i}
									className="grid items-center gap-2"
									style={{ gridTemplateColumns: "1fr 1fr auto" }}
								>
									<Input
										value={f}
										placeholder="Field"
										onChange={({ detail: d }) =>
											setPairs(
												pairs.map((p, j) => (j === i ? [d.value, p[1]] : p)),
											)
										}
									/>
									<Input
										value={v}
										placeholder="Value"
										onChange={({ detail: d }) =>
											setPairs(
												pairs.map((p, j) => (j === i ? [p[0], d.value] : p)),
											)
										}
									/>
									<Button
										variant="icon"
										iconName="remove"
										ariaLabel={`Remove field ${i + 1}`}
										disabled={pairs.length === 1}
										onClick={() => setPairs(pairs.filter((_, j) => j !== i))}
									/>
								</div>
							))}
							<Button
								iconName="add-plus"
								onClick={() =>
									setPairs([
										...pairs,
										[
											fields.find((f) => !pairs.some(([p]) => p === f)) ?? "",
											"",
										],
									])
								}
							>
								Add field
							</Button>
						</SpaceBetween>
					</FormField>
				</SpaceBetween>
			</Modal>
		</SpaceBetween>
	);
};
