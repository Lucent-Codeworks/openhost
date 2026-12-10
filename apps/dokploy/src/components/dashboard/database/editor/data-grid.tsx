import Box from "@cloudscape-design/components/box";
import Icon from "@cloudscape-design/components/icon";
import Spinner from "@cloudscape-design/components/spinner";
import {
	colorBackgroundCellShaded,
	colorBackgroundContainerContent,
	colorBackgroundContainerHeader,
	colorBackgroundItemSelected,
	colorBackgroundStatusError,
	colorBackgroundStatusSuccess,
	colorBackgroundStatusWarning,
	colorBorderDividerDefault,
	colorBorderDividerSecondary,
	colorBorderItemFocused,
	colorBorderItemSelected,
	colorTextBodyDefault,
	colorTextBodySecondary,
	colorTextStatusInactive,
	fontFamilyMonospace,
} from "@cloudscape-design/design-tokens";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
	type ClipboardEvent,
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";

export type GridColumn = {
	key: string;
	name: string;
	type?: string;
	readOnly?: boolean;
	nullable?: boolean;
	primaryKey?: boolean;
};

/** `undefined` means the column's DEFAULT (only on new rows). */
export type CellValue = string | null | undefined;

export type CellEdit = { row: number; col: number; value: CellValue };

export type GridSort = { column: string; direction: "asc" | "desc" }[];

type Point = { row: number; col: number };
type Selection = { anchor: Point; focus: Point };

type Props = {
	columns: GridColumn[];
	rows: CellValue[][];
	rowState?: (row: number) => "new" | "deleted" | undefined;
	isDirty?: (row: number, col: number) => boolean;
	readOnly?: boolean;
	/** Rows at or past `rows.length` are new rows created by a paste. */
	onEdit?: (edits: CellEdit[]) => void;
	sort?: GridSort;
	onSortChange?: (sort: GridSort) => void;
	onSelectedRowsChange?: (rows: number[]) => void;
	onFocusChange?: (cell: { row: number; col: number } | null) => void;
	rowNumberOffset?: number;
	height?: number | string;
	loading?: boolean;
	empty?: ReactNode;
	/** What an `undefined` cell shows; documents use it for a missing field. */
	missingLabel?: string;
};

const ROW_HEIGHT = 30;
const HEADER_HEIGHT = 42;
const GUTTER_WIDTH = 56;
const MIN_WIDTH = 60;

const defaultWidth = (column: GridColumn) => {
	const type = column.type ?? "";
	if (type === "boolean") return 90;
	if (/int|serial|numeric|decimal|float|real|double|money/.test(type))
		return 120;
	if (/timestamp|date|time|uuid/.test(type)) return 200;
	if (/json|text|char/.test(type)) return 240;
	return Math.max(140, Math.min(260, column.name.length * 9 + 60));
};

const normalize = ({ anchor, focus }: Selection) => ({
	top: Math.min(anchor.row, focus.row),
	bottom: Math.max(anchor.row, focus.row),
	left: Math.min(anchor.col, focus.col),
	right: Math.max(anchor.col, focus.col),
});

const display = (value: CellValue, missingLabel: string) => {
	if (value === undefined) return missingLabel;
	if (value === null) return "NULL";
	return value.length > 300
		? `${value.slice(0, 300).replaceAll("\n", "⏎")}…`
		: value.replaceAll("\n", "⏎");
};

const toTsv = (rows: CellValue[][]) =>
	rows
		.map((row) =>
			row
				.map((value) => {
					const text = value ?? "";
					return /[\t\n"]/.test(text)
						? `"${text.replaceAll('"', '""')}"`
						: text;
				})
				.join("\t"),
		)
		.join("\n");

/** Parses spreadsheet clipboard text: tabs, newlines, quoted cells. */
export const parseTsv = (text: string): string[][] => {
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = "";
	let quoted = false;
	let atCellStart = true;
	const source = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
	for (let i = 0; i < source.length; i++) {
		const ch = source[i];
		if (quoted) {
			if (ch === '"' && source[i + 1] === '"') {
				cell += '"';
				i++;
			} else if (ch === '"') {
				quoted = false;
			} else {
				cell += ch;
			}
			continue;
		}
		if (ch === '"' && atCellStart) {
			quoted = true;
			atCellStart = false;
		} else if (ch === "\t") {
			row.push(cell);
			cell = "";
			atCellStart = true;
		} else if (ch === "\n") {
			row.push(cell);
			rows.push(row);
			row = [];
			cell = "";
			atCellStart = true;
		} else {
			cell += ch;
			atCellStart = false;
		}
	}
	row.push(cell);
	rows.push(row);
	return rows;
};

/**
 * A virtualized spreadsheet: click or drag to select, arrows to move,
 * Enter or typing to edit, Delete to clear, Ctrl+C / Ctrl+V for ranges.
 */
export const DataGrid = ({
	columns,
	rows,
	rowState,
	isDirty,
	readOnly = false,
	onEdit,
	sort = [],
	onSortChange,
	onSelectedRowsChange,
	onFocusChange,
	rowNumberOffset = 0,
	height = 520,
	loading = false,
	empty,
	missingLabel = "DEFAULT",
}: Props) => {
	const scrollRef = useRef<HTMLDivElement>(null);
	const editorRef = useRef<HTMLTextAreaElement>(null);
	const dragging = useRef(false);
	const [selection, setSelection] = useState<Selection | null>(null);
	const [editing, setEditing] = useState<{
		row: number;
		col: number;
		value: string;
	} | null>(null);
	const [widths, setWidths] = useState<Record<string, number>>({});

	const columnWidths = useMemo(
		() => columns.map((c) => widths[c.key] ?? defaultWidth(c)),
		[columns, widths],
	);
	const offsets = useMemo(() => {
		const result: number[] = [];
		let left = GUTTER_WIDTH;
		for (const width of columnWidths) {
			result.push(left);
			left += width;
		}
		return { lefts: result, total: left };
	}, [columnWidths]);

	const virtualizer = useVirtualizer({
		count: rows.length,
		getScrollElement: () => scrollRef.current,
		estimateSize: () => ROW_HEIGHT,
		overscan: 12,
	});

	const columnsKey = columns.map((c) => c.key).join("\u0000");
	// A new result set or table invalidates the selection.
	useEffect(() => {
		setSelection(null);
		setEditing(null);
	}, [columnsKey]);

	useEffect(() => {
		if (!onSelectedRowsChange) return;
		if (!selection) {
			onSelectedRowsChange([]);
			return;
		}
		const { top, bottom } = normalize(selection);
		const selected: number[] = [];
		for (let r = top; r <= Math.min(bottom, rows.length - 1); r++) {
			selected.push(r);
		}
		onSelectedRowsChange(selected);
	}, [selection, rows.length, onSelectedRowsChange]);

	useEffect(() => {
		onFocusChange?.(selection ? selection.focus : null);
	}, [selection, onFocusChange]);

	useEffect(() => {
		if (editing && editorRef.current) {
			const el = editorRef.current;
			el.focus();
			el.setSelectionRange(el.value.length, el.value.length);
		}
	}, [editing?.row, editing?.col]);

	const canEditCell = (row: number, col: number) =>
		!readOnly &&
		!!onEdit &&
		!columns[col]?.readOnly &&
		rowState?.(row) !== "deleted";

	const scrollIntoView = ({ row, col }: Point) => {
		virtualizer.scrollToIndex(row, { align: "auto" });
		const el = scrollRef.current;
		if (!el) return;
		const left = offsets.lefts[col] ?? 0;
		const right = left + (columnWidths[col] ?? 0);
		if (left - GUTTER_WIDTH < el.scrollLeft) {
			el.scrollLeft = left - GUTTER_WIDTH;
		} else if (right > el.scrollLeft + el.clientWidth) {
			el.scrollLeft = right - el.clientWidth;
		}
	};

	const moveTo = (point: Point, extend = false) => {
		const next = {
			row: Math.max(0, Math.min(rows.length - 1, point.row)),
			col: Math.max(0, Math.min(columns.length - 1, point.col)),
		};
		setSelection((current) =>
			extend && current
				? { anchor: current.anchor, focus: next }
				: { anchor: next, focus: next },
		);
		scrollIntoView(next);
	};

	const startEdit = (point: Point, initial?: string) => {
		if (!canEditCell(point.row, point.col)) return;
		const value = rows[point.row]?.[point.col];
		setEditing({
			...point,
			value: initial ?? (typeof value === "string" ? value : ""),
		});
	};

	const commitEdit = (move?: Point) => {
		if (!editing) return;
		const original = rows[editing.row]?.[editing.col];
		if (editing.value !== original) {
			onEdit?.([{ row: editing.row, col: editing.col, value: editing.value }]);
		}
		setEditing(null);
		scrollRef.current?.focus();
		if (move) moveTo(move);
	};

	const clearSelection = () => {
		if (!selection) return;
		const { top, bottom, left, right } = normalize(selection);
		const edits: CellEdit[] = [];
		for (let r = top; r <= bottom; r++) {
			for (let c = left; c <= right; c++) {
				if (!canEditCell(r, c)) continue;
				const nullable = columns[c]?.nullable !== false;
				edits.push({ row: r, col: c, value: nullable ? null : "" });
			}
		}
		if (edits.length > 0) onEdit?.(edits);
	};

	const selectedValues = () => {
		if (!selection) return [];
		const { top, bottom, left, right } = normalize(selection);
		const out: CellValue[][] = [];
		for (let r = top; r <= bottom; r++) {
			out.push((rows[r] ?? []).slice(left, right + 1));
		}
		return out;
	};

	const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (editing || event.target !== scrollRef.current) return;
		const mod = event.ctrlKey || event.metaKey;
		if (mod && event.key.toLowerCase() === "a") {
			event.preventDefault();
			if (rows.length === 0) return;
			setSelection({
				anchor: { row: 0, col: 0 },
				focus: { row: rows.length - 1, col: columns.length - 1 },
			});
			return;
		}
		if (mod && event.key.toLowerCase() === "c") {
			const values = selectedValues();
			if (values.length > 0) {
				event.preventDefault();
				void navigator.clipboard?.writeText(toTsv(values));
			}
			return;
		}
		if (!selection) {
			if (rows.length > 0 && event.key.startsWith("Arrow")) {
				event.preventDefault();
				moveTo({ row: 0, col: 0 });
			}
			return;
		}
		const { focus } = selection;
		const page = Math.max(
			1,
			Math.floor(
				((scrollRef.current?.clientHeight ?? 300) - HEADER_HEIGHT) / ROW_HEIGHT,
			),
		);
		const moves: Record<string, Point> = {
			ArrowUp: { row: mod ? 0 : focus.row - 1, col: focus.col },
			ArrowDown: {
				row: mod ? rows.length - 1 : focus.row + 1,
				col: focus.col,
			},
			ArrowLeft: { row: focus.row, col: mod ? 0 : focus.col - 1 },
			ArrowRight: {
				row: focus.row,
				col: mod ? columns.length - 1 : focus.col + 1,
			},
			PageUp: { row: focus.row - page, col: focus.col },
			PageDown: { row: focus.row + page, col: focus.col },
			Home: { row: mod ? 0 : focus.row, col: 0 },
			End: { row: mod ? rows.length - 1 : focus.row, col: columns.length - 1 },
		};
		const move = moves[event.key];
		if (move) {
			event.preventDefault();
			moveTo(move, event.shiftKey);
			return;
		}
		if (event.key === "Tab") {
			event.preventDefault();
			moveTo({
				row: focus.row,
				col: focus.col + (event.shiftKey ? -1 : 1),
			});
			return;
		}
		if (event.key === "Enter" || event.key === "F2") {
			event.preventDefault();
			startEdit(focus);
			return;
		}
		if (event.key === "Escape") {
			setSelection({ anchor: focus, focus });
			return;
		}
		if (event.key === "Delete" || event.key === "Backspace") {
			event.preventDefault();
			clearSelection();
			return;
		}
		if (event.key.length === 1 && !mod && !event.altKey) {
			event.preventDefault();
			startEdit(focus, event.key);
		}
	};

	const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
		if (editing || readOnly || !onEdit || !selection) return;
		const text = event.clipboardData.getData("text/plain");
		if (!text) return;
		event.preventDefault();
		const data = parseTsv(text);
		const { top, left } = normalize(selection);
		const edits: CellEdit[] = [];
		data.forEach((values, r) => {
			values.forEach((value, c) => {
				const row = top + r;
				const col = left + c;
				if (col >= columns.length) return;
				if (row < rows.length && !canEditCell(row, col)) return;
				if (columns[col]?.readOnly) return;
				const nullable = columns[col]?.nullable !== false;
				const textLike = /char|text|json|xml|citext/.test(
					columns[col]?.type ?? "",
				);
				edits.push({
					row,
					col,
					value: value === "" && nullable && !textLike ? null : value,
				});
			});
		});
		if (edits.length > 0) onEdit(edits);
		setSelection({
			anchor: { row: top, col: left },
			focus: {
				row: top + data.length - 1,
				col: Math.min(
					columns.length - 1,
					left + Math.max(...data.map((r) => r.length)) - 1,
				),
			},
		});
	};

	const startResize = (key: string, startX: number, startWidth: number) => {
		const onMove = (e: MouseEvent) =>
			setWidths((w) => ({
				...w,
				[key]: Math.max(MIN_WIDTH, startWidth + e.clientX - startX),
			}));
		const onUp = () => {
			window.removeEventListener("mousemove", onMove);
			window.removeEventListener("mouseup", onUp);
		};
		window.addEventListener("mousemove", onMove);
		window.addEventListener("mouseup", onUp);
	};

	useEffect(() => {
		const stop = () => {
			dragging.current = false;
		};
		window.addEventListener("mouseup", stop);
		return () => window.removeEventListener("mouseup", stop);
	}, []);

	const toggleSort = (column: string, add: boolean) => {
		if (!onSortChange) return;
		const current = sort.find((s) => s.column === column);
		const next: GridSort[number] | null = !current
			? { column, direction: "asc" }
			: current.direction === "asc"
				? { column, direction: "desc" }
				: null;
		const rest = add ? sort.filter((s) => s.column !== column) : [];
		onSortChange(next ? [...rest, next] : rest);
	};

	const range = selection ? normalize(selection) : null;
	const border = `1px solid ${colorBorderDividerSecondary}`;
	const totalHeight = HEADER_HEIGHT + virtualizer.getTotalSize();

	return (
		// biome-ignore lint/a11y/useSemanticElements: a virtualized grid can't be a <table>; the container owns focus and keyboard navigation.
		<div
			ref={scrollRef}
			role="grid"
			aria-rowcount={rows.length}
			aria-colcount={columns.length}
			tabIndex={0}
			onKeyDown={onKeyDown}
			onPaste={onPaste}
			style={{
				height,
				overflow: "auto",
				position: "relative",
				outline: "none",
				border: `1px solid ${colorBorderDividerDefault}`,
				borderRadius: 8,
				background: colorBackgroundContainerContent,
				color: colorTextBodyDefault,
				fontSize: 13,
				userSelect: "none",
			}}
		>
			<div
				style={{
					width: offsets.total,
					height: totalHeight,
					position: "relative",
				}}
			>
				<div
					style={{
						position: "sticky",
						top: 0,
						zIndex: 3,
						display: "flex",
						height: HEADER_HEIGHT,
						background: colorBackgroundContainerHeader,
						borderBottom: `1px solid ${colorBorderDividerDefault}`,
						width: offsets.total,
					}}
				>
					<div
						onMouseDown={() => {
							if (rows.length === 0) return;
							setSelection({
								anchor: { row: 0, col: 0 },
								focus: { row: rows.length - 1, col: columns.length - 1 },
							});
						}}
						style={{
							position: "sticky",
							left: 0,
							zIndex: 4,
							width: GUTTER_WIDTH,
							flex: "none",
							background: colorBackgroundContainerHeader,
							borderRight: border,
						}}
					/>
					{columns.map((column, c) => {
						const sorted = sort.find((s) => s.column === column.key);
						return (
							<div
								key={column.key}
								title={`${column.name}${column.type ? ` (${column.type})` : ""}${onSortChange ? "\nClick to sort, Shift+click to add a sort" : ""}`}
								onClick={(e) => toggleSort(column.key, e.shiftKey)}
								className="flex min-w-0 flex-col justify-center"
								style={{
									position: "relative",
									width: columnWidths[c],
									flex: "none",
									padding: "0 8px",
									borderRight: border,
									cursor: onSortChange ? "pointer" : "default",
								}}
							>
								<span className="flex min-w-0 items-center gap-1">
									{column.primaryKey && (
										<span title="Primary key" className="shrink-0">
											<Icon name="key" size="small" />
										</span>
									)}
									<span className="truncate" style={{ fontWeight: 700 }}>
										{column.name}
									</span>
									{sorted && (
										<span className="shrink-0">
											<Icon
												name={
													sorted.direction === "asc"
														? "caret-up-filled"
														: "caret-down-filled"
												}
												size="small"
											/>
										</span>
									)}
								</span>
								{column.type && (
									<span
										className="truncate"
										style={{ color: colorTextBodySecondary, fontSize: 11 }}
									>
										{column.type}
										{column.readOnly ? " · read-only" : ""}
									</span>
								)}
								<div
									onMouseDown={(e) => {
										e.stopPropagation();
										startResize(column.key, e.clientX, columnWidths[c] ?? 0);
									}}
									onClick={(e) => e.stopPropagation()}
									style={{
										position: "absolute",
										right: -3,
										top: 0,
										bottom: 0,
										width: 6,
										cursor: "col-resize",
										zIndex: 1,
									}}
								/>
							</div>
						);
					})}
				</div>

				{virtualizer.getVirtualItems().map((item) => {
					const r = item.index;
					const values = rows[r] ?? [];
					const state = rowState?.(r);
					const rowSelected = !!range && r >= range.top && r <= range.bottom;
					const rowBackground =
						state === "new"
							? colorBackgroundStatusSuccess
							: state === "deleted"
								? colorBackgroundStatusError
								: undefined;
					return (
						<div
							key={item.key}
							style={{
								position: "absolute",
								top: HEADER_HEIGHT + item.start,
								left: 0,
								height: ROW_HEIGHT,
								width: offsets.total,
								display: "flex",
								background: rowBackground,
							}}
						>
							<div
								onMouseDown={(e) => {
									e.preventDefault();
									scrollRef.current?.focus();
									dragging.current = true;
									setSelection((current) => ({
										anchor:
											e.shiftKey && current
												? { row: current.anchor.row, col: 0 }
												: { row: r, col: 0 },
										focus: { row: r, col: columns.length - 1 },
									}));
								}}
								style={{
									position: "sticky",
									left: 0,
									zIndex: 2,
									width: GUTTER_WIDTH,
									flex: "none",
									display: "flex",
									alignItems: "center",
									justifyContent: "flex-end",
									padding: "0 8px",
									borderRight: border,
									borderBottom: border,
									color: colorTextBodySecondary,
									fontSize: 11,
									background: rowSelected
										? colorBackgroundItemSelected
										: (rowBackground ?? colorBackgroundCellShaded),
									cursor: "pointer",
								}}
							>
								{state === "new" ? "+" : rowNumberOffset + r + 1}
							</div>
							{columns.map((column, c) => {
								const value = values[c];
								const inRange =
									!!range && rowSelected && c >= range.left && c <= range.right;
								const isFocus =
									selection?.focus.row === r && selection.focus.col === c;
								const dirty = isDirty?.(r, c);
								const special = value === null || value === undefined;
								return (
									<div
										key={column.key}
										onMouseDown={(e) => {
											if (e.button !== 0) return;
											e.preventDefault();
											scrollRef.current?.focus();
											if (editing) commitEdit();
											dragging.current = true;
											const point = { row: r, col: c };
											setSelection((current) =>
												e.shiftKey && current
													? { anchor: current.anchor, focus: point }
													: { anchor: point, focus: point },
											);
										}}
										onMouseEnter={() => {
											if (!dragging.current) return;
											setSelection((current) =>
												current
													? {
															anchor: current.anchor,
															focus: { row: r, col: c },
														}
													: current,
											);
										}}
										onDoubleClick={() => startEdit({ row: r, col: c })}
										title={
											typeof value === "string" && value.length > 40
												? value.slice(0, 2000)
												: undefined
										}
										style={{
											width: columnWidths[c],
											flex: "none",
											padding: "0 8px",
											lineHeight: `${ROW_HEIGHT - 1}px`,
											overflow: "hidden",
											whiteSpace: "nowrap",
											textOverflow: "ellipsis",
											borderRight: border,
											borderBottom: border,
											fontFamily: fontFamilyMonospace,
											fontSize: 12,
											color: special ? colorTextStatusInactive : undefined,
											fontStyle: special ? "italic" : undefined,
											textDecoration:
												state === "deleted" ? "line-through" : undefined,
											background: inRange
												? colorBackgroundItemSelected
												: dirty
													? colorBackgroundStatusWarning
													: undefined,
											boxShadow: isFocus
												? `inset 0 0 0 2px ${colorBorderItemFocused}`
												: inRange
													? `inset 0 0 0 1px ${colorBorderItemSelected}`
													: undefined,
											textAlign:
												/int|serial|numeric|decimal|float|real|double|money/.test(
													column.type ?? "",
												) && !special
													? "right"
													: undefined,
										}}
									>
										{display(value, missingLabel)}
									</div>
								);
							})}
							{editing?.row === r && (
								<textarea
									ref={editorRef}
									value={editing.value}
									spellCheck={false}
									onChange={(e) =>
										setEditing((current) =>
											current ? { ...current, value: e.target.value } : current,
										)
									}
									onBlur={() => commitEdit()}
									onKeyDown={(e) => {
										if (e.key === "Escape") {
											e.preventDefault();
											setEditing(null);
											scrollRef.current?.focus();
										} else if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
											e.preventDefault();
											commitEdit({ row: editing.row + 1, col: editing.col });
										} else if (e.key === "Tab") {
											e.preventDefault();
											commitEdit({
												row: editing.row,
												col: editing.col + (e.shiftKey ? -1 : 1),
											});
										}
									}}
									style={{
										position: "absolute",
										left: offsets.lefts[editing.col],
										top: 0,
										zIndex: 1,
										width: Math.max(columnWidths[editing.col] ?? 0, 260),
										height: editing.value.includes("\n") ? 140 : ROW_HEIGHT,
										minHeight: ROW_HEIGHT,
										padding: "5px 8px",
										resize: "both",
										fontFamily: fontFamilyMonospace,
										fontSize: 12,
										lineHeight: "18px",
										border: `2px solid ${colorBorderItemFocused}`,
										background: colorBackgroundContainerContent,
										color: colorTextBodyDefault,
										outline: "none",
										userSelect: "text",
									}}
								/>
							)}
						</div>
					);
				})}
			</div>
			{loading && (
				<div
					style={{
						position: "absolute",
						inset: `${HEADER_HEIGHT}px 0 0 0`,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						pointerEvents: "none",
					}}
				>
					<Spinner size="large" />
				</div>
			)}
			{!loading && rows.length === 0 && (
				<div
					style={{
						position: "absolute",
						inset: `${HEADER_HEIGHT}px 0 0 0`,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
					}}
				>
					{empty ?? (
						<Box color="text-body-secondary" textAlign="center">
							No rows
						</Box>
					)}
				</div>
			)}
		</div>
	);
};
