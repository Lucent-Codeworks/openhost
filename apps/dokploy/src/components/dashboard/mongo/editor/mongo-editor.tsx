import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import PanelLayout from "@cloudscape-design/components/panel-layout";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import Spinner from "@cloudscape-design/components/spinner";
import {
	colorBackgroundContainerContent,
	colorBorderDividerDefault,
} from "@cloudscape-design/design-tokens";
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";
import { AggregationBuilder } from "./aggregation-builder";
import { CollectionDocuments } from "./collection-documents";
import { CollectionStructure } from "./collection-structure";
import { CollectionTree } from "./collection-tree";
import { type CollectionRef, collectionKey } from "./mongo-code";
import {
	MongoEditorContext,
	type MongoEditorContextValue,
	type MongoView,
} from "./mongo-context";
import { MongoShell } from "./mongo-shell";

const VIEWS: { id: MongoView; text: string }[] = [
	{ id: "documents", text: "Documents" },
	{ id: "structure", text: "Structure" },
	{ id: "shell", text: "Shell" },
	{ id: "aggregation", text: "Aggregation" },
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

/** Spreadsheet-style browser and editor for a MongoDB service. */
export const MongoEditor = ({ mongoId }: { mongoId: string }) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canWrite = !!permissions?.service.create;

	const [chosenDatabase, setChosenDatabase] = useState<string | null>(null);
	// The catalog lists every database, so it doesn't depend on which one is
	// picked; that only decides what `db` is in scripts.
	const catalog = api.mongoEditor.catalog.useQuery(
		{ mongoId },
		{ refetchOnWindowFocus: false, retry: false },
	);
	const run = api.mongoEditor.run.useMutation();

	const firstDatabase =
		catalog.data?.databases.find((d) => !d.empty)?.name ??
		catalog.data?.databases[0]?.name ??
		"test";
	const database = chosenDatabase ?? firstDatabase;

	const [collection, setCollection] = useState<CollectionRef | null>(null);
	const [view, setView] = useState<MongoView>("documents");
	const [shellText, setShellText] = useState("");
	const [shellNonce, setShellNonce] = useState(0);
	const dirty = useRef(false);
	const [pending, setPending] = useState<(() => void) | null>(null);

	const guard = useCallback((next: () => void) => {
		if (dirty.current) setPending(() => next);
		else next();
	}, []);

	const selected = useMemo(
		() =>
			collection
				? catalog.data?.collections.find(
						(c) =>
							c.database === collection.database && c.name === collection.name,
					)
				: undefined,
		[catalog.data, collection],
	);

	const value: MongoEditorContextValue = {
		mongoId,
		database,
		catalog: catalog.data,
		catalogLoading: catalog.isLoading,
		refreshCatalog: () => catalog.refetch(),
		canWrite,
		collection,
		selectCollection: (next, nextView) =>
			guard(() => {
				setCollection(next);
				if (next) setChosenDatabase(next.database);
				if (nextView) setView(nextView);
				else if (view !== "structure") setView("documents");
			}),
		selectDatabase: (name) => setChosenDatabase(name),
		setView,
		openInShell: (script) =>
			guard(() => {
				setShellText(script);
				setShellNonce((n) => n + 1);
				setView("shell");
			}),
		run: (script, options) =>
			run.mutateAsync({
				mongoId,
				database,
				script,
				maxRows: options?.maxRows,
			}),
		setDirty: useCallback((next: boolean) => {
			dirty.current = next;
		}, []),
	};

	const toolbar = (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<div className="flex flex-wrap items-center gap-2">
				<Button
					iconName="refresh"
					ariaLabel="Reload databases and collections"
					loading={catalog.isFetching}
					onClick={() => guard(() => void catalog.refetch())}
				/>
				{catalog.data && (
					<Box variant="small" color="text-body-secondary">
						MongoDB {catalog.data.version} · connected as {catalog.data.user}
						{catalog.data.replicaSet
							? " · replica set (saves are transactional)"
							: ""}
					</Box>
				)}
			</div>
			<SegmentedControl
				selectedId={view}
				label="View"
				options={VIEWS}
				onChange={({ detail }) => setView(detail.selectedId as MongoView)}
			/>
		</div>
	);

	const main = (() => {
		if (view !== "documents" && view !== "structure") return null;
		if (!collection) {
			return (
				<EmptyState title="Select a collection">
					Pick a collection on the left to browse and edit its{" "}
					{view === "documents" ? "documents" : "fields, indexes and rules"}.
				</EmptyState>
			);
		}
		if (!selected) {
			return catalog.isFetching ? (
				<Box textAlign="center" padding="xxl">
					<Spinner size="large" />
				</Box>
			) : (
				<EmptyState title="Collection not found">
					{collection.database}.{collection.name} no longer exists.
				</EmptyState>
			);
		}
		return view === "documents" ? (
			<CollectionDocuments
				key={collectionKey(selected)}
				collection={selected}
			/>
		) : (
			<CollectionStructure
				key={collectionKey(selected)}
				collection={selected}
			/>
		);
	})();

	return (
		<MongoEditorContext.Provider value={value}>
			<div className="flex flex-col gap-3">
				{toolbar}
				{catalog.error ? (
					<Alert type="error" header="Couldn't connect to the database">
						{catalog.error.message}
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
							panelContent={<CollectionTree />}
							mainContent={
								<div style={{ padding: 16 }}>
									{main}
									<div
										style={{ display: view === "shell" ? undefined : "none" }}
									>
										<MongoShell initial={shellText} nonce={shellNonce} />
									</div>
									<div
										style={{
											display: view === "aggregation" ? undefined : "none",
										}}
									>
										<AggregationBuilder />
									</div>
								</div>
							}
							i18nStrings={{
								resizeHandleAriaLabel: "Resize the collection list",
								resizeHandleTooltipText: "Drag or select to resize",
							}}
						/>
					</div>
				)}
			</div>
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
				You have document edits that haven't been saved. Leaving this collection
				discards them.
			</Modal>
		</MongoEditorContext.Provider>
	);
};
