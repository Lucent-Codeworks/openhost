import Alert from "@cloudscape-design/components/alert";
import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Grid from "@cloudscape-design/components/grid";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useMemo, useState } from "react";
import { CodeEditor } from "~/components/shared/code-editor";
import { useEditor } from "./editor-context";
import {
	type Aggregate,
	buildQuerySql,
	type ColumnRef,
	emptyQuery,
	type JoinType,
	NO_VALUE_OPERATORS,
	type QueryJoin,
	type QueryModel,
	type QueryOperator,
	type QuerySource,
	uniqueAlias,
} from "./query-model";
import { ScriptResults } from "./script-results";
import { columnsOf, type ScriptResult, tableKey } from "./sql";

const JOIN_TYPES: JoinType[] = ["INNER", "LEFT", "RIGHT", "FULL"];
const AGGREGATES: { value: Aggregate; label: string }[] = [
	{ value: "", label: "Value" },
	{ value: "COUNT", label: "Count" },
	{ value: "COUNT DISTINCT", label: "Count distinct" },
	{ value: "SUM", label: "Sum" },
	{ value: "AVG", label: "Average" },
	{ value: "MIN", label: "Minimum" },
	{ value: "MAX", label: "Maximum" },
];
const OPERATORS: QueryOperator[] = [
	"=",
	"<>",
	"<",
	"<=",
	">",
	">=",
	"contains",
	"starts with",
	"LIKE",
	"ILIKE",
	"IN",
	"NOT IN",
	"IS NULL",
	"IS NOT NULL",
];

const refValue = (ref: ColumnRef | null) =>
	ref ? `${ref.source}\u0000${ref.column}` : "";
const parseRef = (value: string | undefined): ColumnRef | null => {
	if (!value) return null;
	const [source, column] = value.split("\u0000");
	return source && column ? { source, column } : null;
};

export const QueryBuilder = () => {
	const { catalog, canWrite, run, openInSqlEditor, dialect } = useEditor();
	const postgres = dialect.engine === "postgres";
	// MySQL and MariaDB have no FULL JOIN, and their LIKE already ignores case.
	const joinTypes = postgres
		? JOIN_TYPES
		: JOIN_TYPES.filter((t) => t !== "FULL");
	const operators = postgres
		? OPERATORS
		: OPERATORS.filter((o) => o !== "ILIKE");
	const [model, setModel] = useState<QueryModel>(emptyQuery);
	const [running, setRunning] = useState(false);
	const [result, setResult] = useState<ScriptResult | null>(null);
	const [error, setError] = useState<string | null>(null);

	const update = (patch: Partial<QueryModel>) =>
		setModel((m) => ({ ...m, ...patch }));

	const tables = catalog?.tables ?? [];
	const tableOptions = tables.map((t) => ({
		value: tableKey(t),
		label: t.schema === "public" ? t.name : tableKey(t),
		description: t.schema === "public" ? undefined : t.schema,
	}));
	const findTable = (key: string | undefined) =>
		tables.find((t) => tableKey(t) === key);

	const sources: QuerySource[] = model.base ? [model.base, ...model.joins] : [];

	const columnOptions: SelectProps.OptionGroup[] = useMemo(
		() =>
			sources.map((source) => ({
				label: source.alias,
				options: columnsOf(catalog, source).map((c) => ({
					value: refValue({ source: source.alias, column: c.name }),
					label: `${source.alias}.${c.name}`,
					description: c.type,
				})),
			})),
		[catalog, sources.map((s) => `${s.alias}:${tableKey(s)}`).join("|")],
	);
	const findColumn = (ref: ColumnRef | null) => {
		if (!ref) return null;
		for (const group of columnOptions) {
			const match = group.options.find(
				(o) => "value" in o && o.value === refValue(ref),
			);
			if (match) return match as SelectProps.Option;
		}
		return null;
	};
	const columnSelect = (
		ref: ColumnRef | null,
		onChange: (ref: ColumnRef | null) => void,
		placeholder = "Choose a column",
	) => (
		<Select
			selectedOption={findColumn(ref)}
			options={columnOptions}
			filteringType="auto"
			placeholder={placeholder}
			expandToViewport
			onChange={({ detail }) => onChange(parseRef(detail.selectedOption.value))}
		/>
	);

	/** Picks join columns from a foreign key between the new table and any source already in the query. */
	const joinFor = (key: string): QueryJoin | null => {
		const table = findTable(key);
		if (!table || !model.base) return null;
		const alias = uniqueAlias(
			table.name,
			sources.map((s) => s.alias),
		);
		const next: QueryJoin = {
			schema: table.schema,
			name: table.name,
			alias,
			type: "LEFT",
			on: { left: null, right: null },
		};
		for (const source of sources) {
			const fk = (catalog?.constraints ?? []).find(
				(c) =>
					c.type === "f" &&
					((c.schema === source.schema &&
						c.table === source.name &&
						c.refSchema === table.schema &&
						c.refTable === table.name) ||
						(c.schema === table.schema &&
							c.table === table.name &&
							c.refSchema === source.schema &&
							c.refTable === source.name)),
			);
			const from = fk?.columns?.[0];
			const to = fk?.refColumns?.[0];
			if (!fk || !from || !to) continue;
			const sourceIsReferencing =
				fk.schema === source.schema && fk.table === source.name;
			next.on = sourceIsReferencing
				? {
						left: { source: source.alias, column: from },
						right: { source: alias, column: to },
					}
				: {
						left: { source: source.alias, column: to },
						right: { source: alias, column: from },
					};
			break;
		}
		return next;
	};

	const related = new Set(
		(catalog?.constraints ?? [])
			.filter((c) => c.type === "f")
			.flatMap((c) =>
				sources.some((s) => s.schema === c.schema && s.name === c.table)
					? [`${c.refSchema}.${c.refTable}`]
					: sources.some(
								(s) => s.schema === c.refSchema && s.name === c.refTable,
							)
						? [`${c.schema}.${c.table}`]
						: [],
			),
	);
	const joinTableOptions: SelectProps.OptionGroup[] = [
		{
			label: "Related by a foreign key",
			options: tableOptions.filter((o) => related.has(o.value)),
		},
		{
			label: "All tables",
			options: tableOptions.filter((o) => !related.has(o.value)),
		},
	].filter((g) => g.options.length > 0);

	const sql = buildQuerySql(model, dialect);

	const runQuery = async () => {
		if (!sql) return;
		setRunning(true);
		setError(null);
		try {
			setResult(await run(sql, { transaction: true }));
		} catch (e) {
			setResult(null);
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setRunning(false);
		}
	};

	return (
		<SpaceBetween size="l">
			<Container
				header={
					<Header
						variant="h3"
						description="Start from a table, then join related tables."
						actions={
							<Button
								disabled={!model.base}
								onClick={() => {
									setModel(emptyQuery());
									setResult(null);
								}}
							>
								Start over
							</Button>
						}
					>
						Tables
					</Header>
				}
			>
				<SpaceBetween size="l">
					<FormField label="From">
						<Select
							selectedOption={
								model.base
									? (tableOptions.find(
											(o) => o.value === tableKey(model.base as QuerySource),
										) ?? null)
									: null
							}
							options={tableOptions}
							filteringType="auto"
							placeholder="Choose a table"
							onChange={({ detail }) => {
								const table = findTable(detail.selectedOption.value);
								if (!table) return;
								setModel({
									...emptyQuery(),
									base: {
										schema: table.schema,
										name: table.name,
										alias: table.name,
									},
								});
								setResult(null);
							}}
						/>
					</FormField>
					{model.base && (
						<AttributeEditor
							items={model.joins}
							addButtonText="Add join"
							removeButtonText="Remove"
							empty="No joins"
							onAddButtonClick={() =>
								update({
									joins: [
										...model.joins,
										{
											schema: "",
											name: "",
											alias: "",
											type: "LEFT",
											on: { left: null, right: null },
										},
									],
								})
							}
							onRemoveButtonClick={({ detail }) =>
								update({
									joins: model.joins.filter((_, i) => i !== detail.itemIndex),
								})
							}
							definition={[
								{
									label: "Join",
									control: (join, i) => (
										<Select
											selectedOption={{
												value: join.type,
												label: `${join.type} JOIN`,
											}}
											options={joinTypes.map((value) => ({
												value,
												label: `${value} JOIN`,
											}))}
											onChange={({ detail }) =>
												update({
													joins: model.joins.map((j, k) =>
														k === i
															? {
																	...j,
																	type: detail.selectedOption.value as JoinType,
																}
															: j,
													),
												})
											}
										/>
									),
								},
								{
									label: "Table",
									control: (join, i) => (
										<Select
											selectedOption={
												join.name
													? { value: tableKey(join), label: join.alias }
													: null
											}
											options={joinTableOptions}
											filteringType="auto"
											placeholder="Choose a table"
											expandToViewport
											onChange={({ detail }) => {
												const next = joinFor(detail.selectedOption.value ?? "");
												if (!next) return;
												update({
													joins: model.joins.map((j, k) =>
														k === i ? { ...next, type: j.type } : j,
													),
												});
											}}
										/>
									),
								},
								{
									label: "On",
									control: (join, i) =>
										columnSelect(join.on.left, (left) =>
											update({
												joins: model.joins.map((j, k) =>
													k === i ? { ...j, on: { ...j.on, left } } : j,
												),
											}),
										),
								},
								{
									label: "Equals",
									control: (join, i) =>
										columnSelect(join.on.right, (right) =>
											update({
												joins: model.joins.map((j, k) =>
													k === i ? { ...j, on: { ...j.on, right } } : j,
												),
											}),
										),
								},
							]}
						/>
					)}
				</SpaceBetween>
			</Container>

			{model.base && (
				<Container
					header={
						<Header
							variant="h3"
							description="Leave empty to return every column. Adding a count, sum or other summary groups by the plain columns."
						>
							Columns
						</Header>
					}
				>
					<SpaceBetween size="m">
						<AttributeEditor
							items={model.columns}
							addButtonText="Add column"
							removeButtonText="Remove"
							empty="All columns"
							onAddButtonClick={() =>
								update({
									columns: [
										...model.columns,
										{ ref: null, aggregate: "", alias: "" },
									],
								})
							}
							onRemoveButtonClick={({ detail }) =>
								update({
									columns: model.columns.filter(
										(_, i) => i !== detail.itemIndex,
									),
								})
							}
							definition={[
								{
									label: "Column",
									control: (column, i) =>
										columnSelect(
											column.ref,
											(ref) =>
												update({
													columns: model.columns.map((c, k) =>
														k === i ? { ...c, ref } : c,
													),
												}),
											column.aggregate === "COUNT"
												? "All rows (*)"
												: "Choose a column",
										),
								},
								{
									label: "Show",
									control: (column, i) => (
										<Select
											selectedOption={
												AGGREGATES.find((a) => a.value === column.aggregate) ??
												null
											}
											options={AGGREGATES}
											onChange={({ detail }) =>
												update({
													columns: model.columns.map((c, k) =>
														k === i
															? {
																	...c,
																	aggregate: (detail.selectedOption.value ??
																		"") as Aggregate,
																}
															: c,
													),
												})
											}
										/>
									),
								},
								{
									label: "Name in results",
									control: (column, i) => (
										<Input
											value={column.alias}
											placeholder="Optional"
											onChange={({ detail }) =>
												update({
													columns: model.columns.map((c, k) =>
														k === i ? { ...c, alias: detail.value } : c,
													),
												})
											}
										/>
									),
								},
							]}
						/>
						<Checkbox
							checked={model.distinct}
							onChange={({ detail }) => update({ distinct: detail.checked })}
						>
							Remove duplicate rows (DISTINCT)
						</Checkbox>
					</SpaceBetween>
				</Container>
			)}

			{model.base && (
				<Container
					header={
						<Header
							variant="h3"
							actions={
								<SegmentedControl
									selectedId={model.match}
									label="Match"
									options={[
										{ id: "AND", text: "Match all" },
										{ id: "OR", text: "Match any" },
									]}
									onChange={({ detail }) =>
										update({ match: detail.selectedId as "AND" | "OR" })
									}
								/>
							}
						>
							Filters
						</Header>
					}
				>
					<AttributeEditor
						items={model.filters}
						addButtonText="Add filter"
						removeButtonText="Remove"
						empty="No filters"
						onAddButtonClick={() =>
							update({
								filters: [
									...model.filters,
									{ ref: null, operator: "=", value: "" },
								],
							})
						}
						onRemoveButtonClick={({ detail }) =>
							update({
								filters: model.filters.filter((_, i) => i !== detail.itemIndex),
							})
						}
						definition={[
							{
								label: "Column",
								control: (filter, i) =>
									columnSelect(filter.ref, (ref) =>
										update({
											filters: model.filters.map((f, k) =>
												k === i ? { ...f, ref } : f,
											),
										}),
									),
							},
							{
								label: "Condition",
								control: (filter, i) => (
									<Select
										selectedOption={{ value: filter.operator }}
										options={operators.map((value) => ({ value }))}
										onChange={({ detail }) =>
											update({
												filters: model.filters.map((f, k) =>
													k === i
														? {
																...f,
																operator: detail.selectedOption
																	.value as QueryOperator,
															}
														: f,
												),
											})
										}
									/>
								),
							},
							{
								label: "Value",
								control: (filter, i) => (
									<Input
										value={filter.value}
										disabled={NO_VALUE_OPERATORS.includes(filter.operator)}
										placeholder={
											filter.operator.includes("IN") ? "a, b, c" : undefined
										}
										onChange={({ detail }) =>
											update({
												filters: model.filters.map((f, k) =>
													k === i ? { ...f, value: detail.value } : f,
												),
											})
										}
									/>
								),
							},
						]}
					/>
				</Container>
			)}

			{model.base && (
				<Container header={<Header variant="h3">Sort and limit</Header>}>
					<Grid
						gridDefinition={[
							{ colspan: { default: 12, s: 9 } },
							{ colspan: { default: 12, s: 3 } },
						]}
					>
						<AttributeEditor
							items={model.sort}
							addButtonText="Add sort"
							removeButtonText="Remove"
							empty="Unsorted"
							onAddButtonClick={() =>
								update({
									sort: [...model.sort, { ref: null, direction: "ASC" }],
								})
							}
							onRemoveButtonClick={({ detail }) =>
								update({
									sort: model.sort.filter((_, i) => i !== detail.itemIndex),
								})
							}
							definition={[
								{
									label: "Column",
									control: (sort, i) =>
										columnSelect(sort.ref, (ref) =>
											update({
												sort: model.sort.map((s, k) =>
													k === i ? { ...s, ref } : s,
												),
											}),
										),
								},
								{
									label: "Direction",
									control: (sort, i) => (
										<Select
											selectedOption={{
												value: sort.direction,
												label:
													sort.direction === "ASC" ? "Ascending" : "Descending",
											}}
											options={[
												{ value: "ASC", label: "Ascending" },
												{ value: "DESC", label: "Descending" },
											]}
											onChange={({ detail }) =>
												update({
													sort: model.sort.map((s, k) =>
														k === i
															? {
																	...s,
																	direction: detail.selectedOption.value as
																		| "ASC"
																		| "DESC",
																}
															: s,
													),
												})
											}
										/>
									),
								},
							]}
						/>
						<FormField label="Row limit" description="Empty for no limit.">
							<Input
								type="number"
								value={model.limit}
								onChange={({ detail }) => update({ limit: detail.value })}
							/>
						</FormField>
					</Grid>
				</Container>
			)}

			<Container
				header={
					<Header
						variant="h3"
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									disabled={!sql || !canWrite}
									onClick={() => openInSqlEditor(sql)}
								>
									Open in SQL editor
								</Button>
								<Button
									variant="primary"
									disabled={!sql || !canWrite}
									loading={running}
									onClick={() => void runQuery()}
								>
									Run query
								</Button>
							</SpaceBetween>
						}
					>
						SQL
					</Header>
				}
			>
				<SpaceBetween size="m">
					{sql ? (
						<CodeEditor language="sql" value={sql} disabled lineWrapping />
					) : (
						<Box color="text-body-secondary">Choose a table to start.</Box>
					)}
					{!canWrite && (
						<Alert type="info">
							Running queries needs permission to change services.
						</Alert>
					)}
					{error && (
						<Alert type="error" header="Couldn't run the query">
							{error}
						</Alert>
					)}
					{result && <ScriptResults result={result} height={400} />}
				</SpaceBetween>
			</Container>
		</SpaceBetween>
	);
};
