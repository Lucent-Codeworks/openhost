import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Tabs from "@cloudscape-design/components/tabs";
import { useEffect, useMemo, useState } from "react";
import { DataGrid, type GridColumn } from "./data-grid";
import type { ScriptResult, StatementResult } from "./sql";
import { download } from "./table-data";

const csv = (result: StatementResult) =>
	[result.columns, ...result.rows]
		.map((row) =>
			row
				.map((value) =>
					value === null
						? ""
						: /[",\n\r]/.test(value)
							? `"${value.replaceAll('"', '""')}"`
							: value,
				)
				.join(","),
		)
		.join("\n");

const summary = (result: StatementResult) => {
	const time =
		result.durationMs !== null ? ` · ${result.durationMs.toFixed(1)} ms` : "";
	if (result.status === "skipped") return "Not run";
	if (result.status === "error") return "Failed";
	if (result.columns.length > 0) {
		return `${result.rowCount.toLocaleString()} ${result.rowCount === 1 ? "row" : "rows"}${result.truncated ? ` (showing ${result.rows.length.toLocaleString()})` : ""}${time}`;
	}
	return `${result.command ?? "Done"}${time}`;
};

const StatementOutput = ({
	result,
	height,
}: {
	result: StatementResult;
	height: number | string;
}) => {
	const columns: GridColumn[] = useMemo(
		() =>
			result.columns.map((name, i) => ({
				key: `${i}:${name}`,
				name,
			})),
		[result.columns],
	);
	if (result.status === "error") {
		return (
			<Alert type="error" header={`Line ${result.line}: the statement failed`}>
				<Box variant="code">
					<span style={{ whiteSpace: "pre-wrap" }}>{result.error}</span>
				</Box>
			</Alert>
		);
	}
	if (result.status === "skipped") {
		return (
			<Box color="text-body-secondary" padding="s">
				Not run because an earlier statement failed.
			</Box>
		);
	}
	if (result.columns.length === 0) {
		return (
			<Box padding="s">
				<StatusIndicator type="success">{summary(result)}</StatusIndicator>
			</Box>
		);
	}
	return (
		<SpaceBetween size="xs">
			<div className="flex items-center justify-between gap-2">
				<StatusIndicator type={result.truncated ? "warning" : "success"}>
					{summary(result)}
				</StatusIndicator>
				<Button
					variant="inline-link"
					iconName="download"
					onClick={() => download("query-result.csv", csv(result), "text/csv")}
				>
					Export CSV
				</Button>
			</div>
			<DataGrid columns={columns} rows={result.rows} readOnly height={height} />
		</SpaceBetween>
	);
};

const label = (result: StatementResult, index: number) => {
	const text = result.sql.replace(/\s+/g, " ").trim();
	return `${index + 1}. ${text.length > 28 ? `${text.slice(0, 28)}…` : text}`;
};

/** Every statement's output; a tab per statement when there are several. */
export const ScriptResults = ({
	result,
	height = 360,
}: {
	result: ScriptResult;
	height?: number | string;
}) => {
	const failed = result.statements.findIndex((s) => s.status === "error");
	const lastWithRows = result.statements.reduce(
		(last, s, i) => (s.status === "success" && s.columns.length > 0 ? i : last),
		-1,
	);
	const initial =
		failed !== -1 ? failed : lastWithRows !== -1 ? lastWithRows : 0;
	const [active, setActive] = useState(String(initial));
	useEffect(() => setActive(String(initial)), [result, initial]);

	return (
		<SpaceBetween size="s">
			{result.rolledBack && (
				<Alert type="warning">
					The run was inside a transaction, so the changes made by the earlier
					statements were rolled back.
				</Alert>
			)}
			{result.outputTruncated && (
				<Alert type="warning">
					The output was too large and was cut off. Add a LIMIT to see complete
					results.
				</Alert>
			)}
			{result.statements.length === 1 && result.statements[0] ? (
				<StatementOutput result={result.statements[0]} height={height} />
			) : (
				<Tabs
					activeTabId={active}
					onChange={({ detail }) => setActive(detail.activeTabId)}
					variant="container"
					disableContentPaddings
					tabs={result.statements.map((statement, i) => ({
						id: String(i),
						label: (
							<span title={statement.sql}>
								{statement.status === "error" ? "⚠ " : ""}
								{label(statement, i)}
							</span>
						),
						content: (
							<div style={{ padding: 12 }}>
								<StatementOutput result={statement} height={height} />
							</div>
						),
					}))}
				/>
			)}
			{result.messages && (
				<ExpandableSection headerText="Messages" variant="footer">
					<Box variant="code">
						<span style={{ whiteSpace: "pre-wrap" }}>{result.messages}</span>
					</Box>
				</ExpandableSection>
			)}
		</SpaceBetween>
	);
};
