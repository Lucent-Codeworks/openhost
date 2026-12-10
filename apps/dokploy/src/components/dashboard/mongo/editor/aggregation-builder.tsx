import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Toggle from "@cloudscape-design/components/toggle";
import { useEffect, useState } from "react";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";
import {
	type CollectionRef,
	collectionExpr,
	collectionKey,
	type MongoScriptResult,
} from "./mongo-code";
import { useMongoEditor } from "./mongo-context";
import { MongoResults } from "./mongo-results";

type Stage = { id: number; operator: string; body: string; enabled: boolean };

const PREVIEW_LIMIT = 20;

const key = (f: string) =>
	/^[A-Za-z_$][\w$]*$/.test(f) ? f : JSON.stringify(f);
const path = (f: string) => JSON.stringify(`$${f}`);

const TEMPLATES: Record<string, (field: string) => string> = {
	$match: (f) => `{ ${key(f)}: { $exists: true } }`,
	$project: (f) => `{ ${key(f)}: 1 }`,
	$addFields: () => `{ total: { $add: ["$a", "$b"] } }`,
	$group: (f) => `{\n  _id: ${path(f)},\n  count: { $sum: 1 }\n}`,
	$sort: (f) => `{ ${key(f)}: -1 }`,
	$limit: () => "20",
	$skip: () => "0",
	$unwind: (f) => path(f),
	$lookup: (f) =>
		`{\n  from: "other",\n  localField: ${JSON.stringify(f)},\n  foreignField: "_id",\n  as: "joined"\n}`,
	$count: () => `"count"`,
	$sample: () => "{ size: 10 }",
	$replaceRoot: (f) => `{ newRoot: ${path(f)} }`,
	$unset: (f) => JSON.stringify(f),
	$facet: () => `{\n  byCount: [{ $count: "n" }]\n}`,
	$bucket: (f) =>
		`{\n  groupBy: ${path(f)},\n  boundaries: [0, 10, 100],\n  default: "other"\n}`,
	$out: () => `"results"`,
	$merge: () => `{ into: "results" }`,
};

const WRITE_STAGES = new Set(["$out", "$merge"]);

export const AggregationBuilder = () => {
	const { mongoId, database, catalog, collection, canWrite, run, openInShell } =
		useMongoEditor();
	const [target, setTarget] = useState<CollectionRef | null>(collection);
	const [stages, setStages] = useState<Stage[]>([]);
	const [nextId, setNextId] = useState(1);
	const [running, setRunning] = useState<number | "all" | null>(null);
	const [result, setResult] = useState<{
		label: string;
		value: MongoScriptResult;
	} | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (collection) setTarget(collection);
	}, [collection]);

	const fields = api.mongoEditor.fields.useQuery(
		{
			mongoId,
			database,
			collectionDatabase: target?.database ?? "",
			collection: target?.name ?? "",
			size: 200,
		},
		{ enabled: !!target, refetchOnWindowFocus: false },
	);
	const firstField =
		fields.data?.fields.find((f) => f.path !== "_id" && !f.path.includes("."))
			?.path ?? "field";

	const addStage = (operator = "$match") => {
		setStages((list) => [
			...list,
			{
				id: nextId,
				operator,
				body: TEMPLATES[operator]?.(firstField) ?? "{}",
				enabled: true,
			},
		]);
		setNextId((n) => n + 1);
	};

	const update = (id: number, patch: Partial<Stage>) =>
		setStages((list) =>
			list.map((s) => (s.id === id ? { ...s, ...patch } : s)),
		);

	const move = (index: number, by: number) =>
		setStages((list) => {
			const next = [...list];
			const [stage] = next.splice(index, 1);
			if (stage) next.splice(index + by, 0, stage);
			return next;
		});

	const pipelineCode = (upTo: number, preview: boolean) => {
		const included = stages
			.slice(0, upTo + 1)
			.filter((s) => s.enabled && (!preview || !WRITE_STAGES.has(s.operator)));
		const items = included.map(
			(s) => `{ ${s.operator}: ${s.body.trim().replaceAll("\n", "\n    ")} }`,
		);
		if (preview) items.push(`{ $limit: ${PREVIEW_LIMIT} }`);
		return `[\n  ${items.join(",\n  ")}\n]`;
	};

	const script = (upTo: number, preview: boolean) =>
		target
			? `${collectionExpr(target, database)}.aggregate(${pipelineCode(upTo, preview)})`
			: "";

	const execute = async (upTo: number | "all") => {
		if (!target) return;
		const index = upTo === "all" ? stages.length - 1 : upTo;
		setRunning(upTo);
		setError(null);
		try {
			const value = await run(script(index, upTo !== "all"), {
				maxRows: 1000,
			});
			setResult({
				label:
					upTo === "all"
						? "Results"
						: `Stage ${index + 1} preview (first ${PREVIEW_LIMIT} documents)`,
				value,
			});
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setRunning(null);
		}
	};

	const collectionOptions = (catalog?.collections ?? []).map((c) => ({
		value: collectionKey(c),
		label: c.name,
		tags: [c.database],
	}));

	return (
		<SpaceBetween size="m">
			{!canWrite && (
				<Alert type="info">
					Running a pipeline needs permission to change services. You can still
					build one and copy it from the shell code.
				</Alert>
			)}
			<div className="flex flex-wrap items-end justify-between gap-2">
				<div style={{ minWidth: 280 }}>
					<FormField label="Collection">
						<Select
							selectedOption={
								target
									? {
											value: collectionKey(target),
											label: target.name,
											tags: [target.database],
										}
									: null
							}
							placeholder="Choose a collection"
							filteringType="auto"
							options={collectionOptions}
							onChange={({ detail }) => {
								const found = catalog?.collections.find(
									(c) => collectionKey(c) === detail.selectedOption.value,
								);
								if (found) {
									setTarget({ database: found.database, name: found.name });
								}
							}}
						/>
					</FormField>
				</div>
				<SpaceBetween direction="horizontal" size="xs">
					<Button
						disabled={!target}
						onClick={() => openInShell(script(stages.length - 1, false))}
					>
						Open in shell
					</Button>
					<Button
						variant="primary"
						iconName="caret-right-filled"
						disabled={!target || !canWrite}
						loading={running === "all"}
						onClick={() => void execute("all")}
					>
						Run pipeline
					</Button>
				</SpaceBetween>
			</div>

			{stages.map((stage, i) => (
				<Container
					key={stage.id}
					header={
						<Header
							variant="h3"
							actions={
								<SpaceBetween direction="horizontal" size="xs">
									<Toggle
										checked={stage.enabled}
										onChange={({ detail }) =>
											update(stage.id, { enabled: detail.checked })
										}
									>
										On
									</Toggle>
									<Button
										iconName="angle-up"
										variant="icon"
										ariaLabel="Move up"
										disabled={i === 0}
										onClick={() => move(i, -1)}
									/>
									<Button
										iconName="angle-down"
										variant="icon"
										ariaLabel="Move down"
										disabled={i === stages.length - 1}
										onClick={() => move(i, 1)}
									/>
									<Button
										iconName="remove"
										variant="icon"
										ariaLabel="Remove stage"
										onClick={() =>
											setStages((list) => list.filter((s) => s.id !== stage.id))
										}
									/>
									<Button
										disabled={!target || !canWrite}
										loading={running === i}
										onClick={() => void execute(i)}
									>
										Preview
									</Button>
								</SpaceBetween>
							}
						>
							<div className="flex items-center gap-3">
								<span>Stage {i + 1}</span>
								<div style={{ minWidth: 180 }}>
									<Select
										selectedOption={{ value: stage.operator }}
										options={Object.keys(TEMPLATES).map((value) => ({
											value,
											description: WRITE_STAGES.has(value)
												? "Writes the results to a collection"
												: undefined,
										}))}
										onChange={({ detail }) => {
											const operator = detail.selectedOption.value ?? "$match";
											update(stage.id, {
												operator,
												body: TEMPLATES[operator]?.(firstField) ?? "{}",
											});
										}}
									/>
								</div>
							</div>
						</Header>
					}
				>
					<CodeEditor
						language="javascript"
						value={stage.body}
						onChange={(body) => update(stage.id, { body })}
						lineNumbers={false}
						wrapperClassName="h-28"
					/>
				</Container>
			))}

			<Box textAlign="center">
				<Button iconName="add-plus" onClick={() => addStage()}>
					Add stage
				</Button>
			</Box>

			{stages.some((s) => s.enabled && WRITE_STAGES.has(s.operator)) && (
				<Alert type="warning">
					$out and $merge write to a collection when you run the pipeline.
					Previews leave them out.
				</Alert>
			)}

			{error && (
				<Alert type="error" header="Couldn't run the pipeline">
					{error}
				</Alert>
			)}
			{result && (
				<SpaceBetween size="xs">
					<Box variant="h4">{result.label}</Box>
					<MongoResults result={result.value} height={360} />
				</SpaceBetween>
			)}
		</SpaceBetween>
	);
};
