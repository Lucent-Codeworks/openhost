import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Modal from "@cloudscape-design/components/modal";
import PanelLayout from "@cloudscape-design/components/panel-layout";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import Select from "@cloudscape-design/components/select";
import Spinner from "@cloudscape-design/components/spinner";
import {
	colorBackgroundContainerContent,
	colorBorderDividerDefault,
} from "@cloudscape-design/design-tokens";
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";
import type { Engine } from "./dialect";
import { mariadbDialect, mysqlDialect } from "./dialect-mysql";
import { postgresDialect } from "./dialect-postgres";
import {
	EditorContext,
	type EditorContextValue,
	type EditorView,
} from "./editor-context";
import { type ObjectAction, ObjectActionModal } from "./object-actions";
import { ObjectTree } from "./object-tree";
import { QueryBuilder } from "./query-builder";
import { formatBytes, type TableRef } from "./sql";
import { SqlEditor } from "./sql-editor";
import { TableData } from "./table-data";
import { TableStructure } from "./table-structure";

const VIEWS: { id: EditorView; text: string }[] = [
	{ id: "data", text: "Data" },
	{ id: "structure", text: "Structure" },
	{ id: "sql", text: "SQL editor" },
	{ id: "builder", text: "Query builder" },
];

const EmptyState = ({
	title,
	children,
}: {
	title: string;
	children?: ReactNode;
}) => (
	<Box textAlign="center" padding="xxl" color="text-body-secondary">
		<b>{title}</b>
		{children && (
			<Box variant="p" color="text-body-secondary">
				{children}
			</Box>
		)}
	</Box>
);

const DIALECTS = {
	postgres: postgresDialect,
	mysql: mysqlDialect,
	mariadb: mariadbDialect,
};

/** Spreadsheet-style browser and editor for a database service. */
export const DatabaseEditor = ({
	engine,
	serviceId,
}: {
	engine: Engine;
	serviceId: string;
}) => {
	const dialect = DIALECTS[engine];
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canWrite = !!permissions?.service.create;
	const utils = api.useUtils();

	const [chosenDatabase, setChosenDatabase] = useState<string | null>(null);
	const databases = api.databaseEditor.databases.useQuery(
		{ engine, serviceId },
		{ refetchOnWindowFocus: false, retry: false },
	);
	const database = chosenDatabase ?? databases.data?.default ?? "";

	const catalog = api.databaseEditor.catalog.useQuery(
		{ engine, serviceId, database },
		{ enabled: !!database, refetchOnWindowFocus: false, retry: false },
	);
	const execute = api.databaseEditor.execute.useMutation();

	const [table, setTable] = useState<TableRef | null>(null);
	const [view, setView] = useState<EditorView>("data");
	const [sqlText, setSqlText] = useState("");
	const [sqlNonce, setSqlNonce] = useState(0);
	const [action, setAction] = useState<ObjectAction | null>(null);
	const dirty = useRef(false);
	const [pending, setPending] = useState<(() => void) | null>(null);

	const guard = useCallback((next: () => void) => {
		if (dirty.current) setPending(() => next);
		else next();
	}, []);

	const selectedTable = useMemo(
		() =>
			table
				? catalog.data?.tables.find(
						(t) => t.schema === table.schema && t.name === table.name,
					)
				: undefined,
		[catalog.data, table],
	);

	const value: EditorContextValue = {
		serviceId,
		dialect,
		database,
		catalog: catalog.data,
		catalogLoading: catalog.isLoading,
		refreshCatalog: () => catalog.refetch(),
		canWrite,
		table,
		selectTable: (next, nextView) =>
			guard(() => {
				setTable(next);
				if (nextView) setView(nextView);
				else if (view !== "structure") setView("data");
			}),
		setView,
		openInSqlEditor: (sql) =>
			guard(() => {
				setSqlText(sql);
				setSqlNonce((n) => n + 1);
				setView("sql");
			}),
		run: (sql, options) =>
			execute.mutateAsync({
				engine,
				serviceId,
				database,
				sql,
				transaction: options?.transaction ?? false,
				maxRows: options?.maxRows,
				continueOnError: options?.continueOnError ?? false,
			}),
		setDirty: useCallback((next: boolean) => {
			dirty.current = next;
		}, []),
	};

	const loadError = databases.error ?? catalog.error;
	const toolbar = (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<div className="flex flex-wrap items-center gap-2">
				{!dialect.schemasAreDatabases && (
					<div style={{ minWidth: 220 }}>
						<Select
							ariaLabel="Database"
							selectedOption={
								database ? { value: database, label: database } : null
							}
							placeholder="Database"
							statusType={databases.isLoading ? "loading" : "finished"}
							options={(databases.data?.databases ?? []).map((d) => ({
								value: d.name,
								label: d.name,
								description: `${formatBytes(d.size)} · owner ${d.owner}`,
							}))}
							onChange={({ detail }) =>
								guard(() => {
									setChosenDatabase(detail.selectedOption.value ?? null);
									setTable(null);
								})
							}
						/>
					</div>
				)}
				<Button
					iconName="refresh"
					ariaLabel="Reload schema"
					loading={catalog.isFetching || databases.isFetching}
					onClick={() =>
						guard(() => {
							void databases.refetch();
							void catalog.refetch();
						})
					}
				/>
				{canWrite && !dialect.schemasAreDatabases && (
					<ButtonDropdown
						variant="normal"
						items={[
							{ id: "create", text: "Create database" },
							{
								id: "drop",
								text: "Drop another database",
								items: (databases.data?.databases ?? [])
									.filter((d) => d.name !== database)
									.map((d) => ({ id: `drop:${d.name}`, text: d.name })),
								disabled: (databases.data?.databases.length ?? 0) < 2,
							},
						]}
						onItemClick={({ detail }) => {
							if (detail.id === "create") setAction({ type: "createDatabase" });
							else if (detail.id.startsWith("drop:")) {
								setAction({
									type: "dropDatabase",
									database: detail.id.slice(5),
								});
							}
						}}
					>
						Database
					</ButtonDropdown>
				)}
				{catalog.data && (
					<Box variant="small" color="text-body-secondary">
						{dialect.label} {catalog.data.version.split(" ")[0]} · connected as{" "}
						{catalog.data.user}
					</Box>
				)}
			</div>
			<SegmentedControl
				selectedId={view}
				label="View"
				options={VIEWS}
				onChange={({ detail }) => setView(detail.selectedId as EditorView)}
			/>
		</div>
	);

	const main = (() => {
		if (view === "data" || view === "structure") {
			if (!table) {
				return (
					<EmptyState title="Select a table">
						Pick a table or view on the left to browse and edit its{" "}
						{view === "data" ? "rows" : "columns, indexes and constraints"}.
					</EmptyState>
				);
			}
			if (!selectedTable) {
				return catalog.isFetching ? (
					<Box textAlign="center" padding="xxl">
						<Spinner size="large" />
					</Box>
				) : (
					<EmptyState title="Table not found">
						{table.schema}.{table.name} no longer exists in this database.
					</EmptyState>
				);
			}
			if (view === "data") {
				return (
					<TableData
						key={`${database}.${selectedTable.schema}.${selectedTable.name}`}
						table={selectedTable}
					/>
				);
			}
			return (
				<TableStructure
					key={`${database}.${selectedTable.schema}.${selectedTable.name}`}
					table={selectedTable}
				/>
			);
		}
		return null;
	})();

	return (
		<EditorContext.Provider value={value}>
			<div className="flex flex-col gap-3">
				{toolbar}
				{loadError ? (
					<Alert type="error" header="Couldn't connect to the database">
						{loadError.message}
					</Alert>
				) : (
					<div
						style={{
							height: "calc(100vh - 230px)",
							minHeight: 620,
							border: `1px solid ${colorBorderDividerDefault}`,
							borderRadius: 12,
							overflow: "hidden",
							background: colorBackgroundContainerContent,
						}}
					>
						<PanelLayout
							panelPosition="side-start"
							resizable
							defaultPanelSize={280}
							minPanelSize={200}
							maxPanelSize={520}
							scrollable
							panelContent={<ObjectTree />}
							mainContent={
								<div style={{ padding: 16 }}>
									{main}
									<div style={{ display: view === "sql" ? undefined : "none" }}>
										<SqlEditor initial={sqlText} nonce={sqlNonce} />
									</div>
									<div
										style={{ display: view === "builder" ? undefined : "none" }}
									>
										<QueryBuilder />
									</div>
								</div>
							}
							i18nStrings={{
								resizeHandleAriaLabel: "Resize the table list",
								resizeHandleTooltipText: "Drag or select to resize",
							}}
						/>
					</div>
				)}
			</div>
			<ObjectActionModal
				action={action}
				onClose={() => setAction(null)}
				onDatabaseChange={(next) => {
					void utils.databaseEditor.databases.invalidate({ engine, serviceId });
					if (next !== undefined) {
						setChosenDatabase(next);
						setTable(null);
					}
				}}
			/>
			<Modal
				visible={!!pending}
				onDismiss={() => setPending(null)}
				header="Discard unsaved changes?"
				footer={
					<ModalFooter
						onCancel={() => setPending(null)}
						cancelLabel="Keep editing"
						primaryLabel="Discard changes"
						onPrimary={() => {
							dirty.current = false;
							pending?.();
							setPending(null);
						}}
					/>
				}
			>
				You have row edits that haven't been saved. Leaving this table discards
				them.
			</Modal>
		</EditorContext.Provider>
	);
};
