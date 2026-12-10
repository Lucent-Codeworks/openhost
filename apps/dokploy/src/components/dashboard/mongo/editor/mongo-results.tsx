import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { colorBorderDividerDefault } from "@cloudscape-design/design-tokens";
import { useMemo } from "react";
import {
	type CellValue,
	DataGrid,
	type GridColumn,
} from "~/components/dashboard/database/editor/data-grid";
import { download } from "~/components/dashboard/database/editor/table-data";
import { CodeEditor } from "~/components/shared/code-editor";
import { type MongoScriptResult, TYPE_LABEL } from "./mongo-code";

const timing = (ms: number | null) =>
	ms === null ? "" : ` · ${ms.toLocaleString()} ms`;

export const MongoResults = ({
	result,
	height = 400,
}: {
	result: MongoScriptResult;
	height?: number | string;
}) => {
	const value = result.result;
	const documents = value.kind === "documents" ? value : null;

	const columns: GridColumn[] = useMemo(
		() =>
			(documents?.columns ?? []).map((c) => ({
				key: c.name,
				name: c.name,
				type: TYPE_LABEL[c.type],
			})),
		[documents],
	);
	const rows: CellValue[][] = useMemo(
		() =>
			(documents?.rows ?? []).map((row) =>
				row.map((cell) =>
					!cell ? undefined : cell.t === "null" ? null : (cell.v ?? ""),
				),
			),
		[documents],
	);

	return (
		<SpaceBetween size="s">
			{result.status === "error" ? (
				<Alert type="error" header="The script failed">
					<Box variant="code">
						<span style={{ whiteSpace: "pre-wrap" }}>{result.error}</span>
					</Box>
				</Alert>
			) : documents ? (
				<SpaceBetween size="xs">
					<div className="flex items-center justify-between gap-2">
						<StatusIndicator type={documents.truncated ? "warning" : "success"}>
							{documents.rows.length.toLocaleString()}{" "}
							{documents.rows.length === 1 ? "document" : "documents"}
							{documents.truncated ? " (more available; raise the limit)" : ""}
							{timing(result.durationMs)}
						</StatusIndicator>
						<Button
							variant="inline-link"
							iconName="download"
							onClick={() =>
								download(
									"results.json",
									JSON.stringify(
										documents.rows.map((row) =>
											Object.fromEntries(
												documents.columns.flatMap((c, i) => {
													const cell = row[i];
													if (!cell) return [];
													if (cell.t === "null") return [[c.name, null]];
													try {
														return [
															[
																c.name,
																cell.c !== undefined
																	? JSON.parse(cell.v ?? "null")
																	: cell.v,
															],
														];
													} catch {
														return [[c.name, cell.v]];
													}
												}),
											),
										),
										null,
										2,
									),
									"application/json",
								)
							}
						>
							Download JSON
						</Button>
					</div>
					<DataGrid
						columns={columns}
						rows={rows}
						readOnly
						missingLabel="—"
						height={height}
					/>
				</SpaceBetween>
			) : value.kind === "value" ? (
				<SpaceBetween size="xs">
					<StatusIndicator type="success">
						Result{timing(result.durationMs)}
					</StatusIndicator>
					<div
						style={{
							border: `1px solid ${colorBorderDividerDefault}`,
							borderRadius: 8,
							overflow: "hidden",
						}}
					>
						<CodeEditor
							language="json"
							value={value.text}
							disabled
							lineWrapping
							height={typeof height === "number" ? `${height}px` : height}
						/>
					</div>
				</SpaceBetween>
			) : (
				<StatusIndicator type="success">
					Done{timing(result.durationMs)}
				</StatusIndicator>
			)}
			{result.output.length > 0 && (
				<ExpandableSection
					defaultExpanded
					headerText={`Printed output (${result.output.length})`}
				>
					<Box variant="code">
						<span style={{ whiteSpace: "pre-wrap" }}>
							{result.output.join("\n")}
						</span>
					</Box>
				</ExpandableSection>
			)}
			{result.notices && (
				<ExpandableSection headerText="Shell messages">
					<Box variant="code" color="text-body-secondary">
						<span style={{ whiteSpace: "pre-wrap" }}>{result.notices}</span>
					</Box>
				</ExpandableSection>
			)}
		</SpaceBetween>
	);
};
