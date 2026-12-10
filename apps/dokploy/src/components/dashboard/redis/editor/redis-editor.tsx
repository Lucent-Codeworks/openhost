import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import PanelLayout from "@cloudscape-design/components/panel-layout";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import {
	colorBackgroundContainerContent,
	colorBorderDividerDefault,
} from "@cloudscape-design/design-tokens";
import { useCallback, useRef, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";
import { KeyBrowser } from "./key-browser";
import { KeyEditor } from "./key-editor";
import { formatBytes, keyId, type RedisText } from "./redis-code";
import { RedisConsole } from "./redis-console";
import {
	RedisEditorContext,
	type RedisEditorContextValue,
	type RedisView,
} from "./redis-context";
import { ServerView } from "./server-view";

const VIEWS: { id: RedisView; text: string }[] = [
	{ id: "keys", text: "Keys" },
	{ id: "console", text: "Console" },
	{ id: "server", text: "Server" },
];

/** Key browser, value editor and console for a Redis service. */
export const RedisEditor = ({ redisId }: { redisId: string }) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canWrite = !!permissions?.service.create;

	const [db, setDb] = useState(0);
	const overview = api.redisEditor.overview.useQuery(
		{ redisId },
		{ refetchOnWindowFocus: false, retry: false },
	);
	const run = api.redisEditor.run.useMutation();

	const [selectedKey, setSelectedKey] = useState<RedisText | null>(null);
	const [view, setView] = useState<RedisView>("keys");
	const [keysVersion, setKeysVersion] = useState(0);
	const [consoleText, setConsoleText] = useState("");
	const [consoleNonce, setConsoleNonce] = useState(0);
	const dirty = useRef(false);
	const [pending, setPending] = useState<(() => void) | null>(null);

	const guard = useCallback((next: () => void) => {
		if (dirty.current) setPending(() => next);
		else next();
	}, []);

	const value: RedisEditorContextValue = {
		redisId,
		db,
		selectDb: (next) =>
			guard(() => {
				setDb(next);
				setSelectedKey(null);
			}),
		overview: overview.data,
		refreshOverview: () => overview.refetch(),
		canWrite,
		selectedKey,
		selectKey: (key) =>
			guard(() => {
				setSelectedKey(key);
				setView("keys");
			}),
		keysVersion,
		refreshKeys: () => setKeysVersion((n) => n + 1),
		setView,
		openInConsole: (commands) =>
			guard(() => {
				setConsoleText(commands);
				setConsoleNonce((n) => n + 1);
				setView("console");
			}),
		run: (commands) => run.mutateAsync({ redisId, db, script: commands }),
		setDirty: useCallback((next: boolean) => {
			dirty.current = next;
		}, []),
	};

	const data = overview.data;
	const toolbar = (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<div className="flex flex-wrap items-center gap-2">
				<Button
					iconName="refresh"
					ariaLabel="Reload keys and server details"
					loading={overview.isFetching}
					onClick={() =>
						guard(() => {
							void overview.refetch();
							setKeysVersion((n) => n + 1);
						})
					}
				/>
				{data && (
					<Box variant="small" color="text-body-secondary">
						{data.server === "valkey" ? "Valkey" : "Redis"} {data.version} ·{" "}
						{formatBytes(data.usedMemory)} used
						{data.maxMemory > 0 ? ` of ${formatBytes(data.maxMemory)}` : ""}
					</Box>
				)}
			</div>
			<SegmentedControl
				selectedId={view}
				label="View"
				options={VIEWS}
				onChange={({ detail }) => setView(detail.selectedId as RedisView)}
			/>
		</div>
	);

	return (
		<RedisEditorContext.Provider value={value}>
			<div className="flex flex-col gap-3">
				{toolbar}
				{overview.error ? (
					<Alert type="error" header="Couldn't connect to the database">
						{overview.error.message}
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
							defaultPanelSize={300}
							minPanelSize={220}
							maxPanelSize={560}
							scrollable
							panelContent={<KeyBrowser />}
							mainContent={
								<div style={{ padding: 16 }}>
									<div
										style={{ display: view === "keys" ? undefined : "none" }}
									>
										{selectedKey ? (
											<KeyEditor
												key={`${db}:${keyId(selectedKey)}`}
												keyName={selectedKey}
											/>
										) : (
											<Box
												textAlign="center"
												padding="xxl"
												color="text-body-secondary"
											>
												<b>Select a key</b>
												<Box variant="p" color="text-body-secondary">
													Pick a key on the left to see and edit its value
													{canWrite ? ", or create a new one." : "."}
												</Box>
											</Box>
										)}
									</div>
									<div
										style={{ display: view === "console" ? undefined : "none" }}
									>
										<RedisConsole initial={consoleText} nonce={consoleNonce} />
									</div>
									{view === "server" && <ServerView />}
								</div>
							}
							i18nStrings={{
								resizeHandleAriaLabel: "Resize the key list",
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
				You have edits to this key that haven't been saved. Leaving it discards
				them.
			</Modal>
		</RedisEditorContext.Provider>
	);
};
