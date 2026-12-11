import * as vscode from "vscode";
import { registerCommands } from "./commands";
import {
	ENV_SCHEME,
	EnvFileSystem,
	ServerSnapshots,
	SNAPSHOT_SCHEME,
} from "./env-fs";
import { InstanceStore } from "./instances";
import { Logs } from "./logs";
import { OpenhostTree } from "./tree";

export function activate(context: vscode.ExtensionContext) {
	const store = new InstanceStore(context);
	const tree = new OpenhostTree(store);
	const logs = new Logs(store);
	const snapshots = new ServerSnapshots();

	const view = vscode.window.createTreeView("openhost.explorer", {
		treeDataProvider: tree,
		showCollapseAll: true,
	});

	context.subscriptions.push(
		view,
		logs,
		vscode.workspace.registerFileSystemProvider(
			ENV_SCHEME,
			new EnvFileSystem(store, snapshots),
			{ isCaseSensitive: true },
		),
		vscode.workspace.registerTextDocumentContentProvider(
			SNAPSHOT_SCHEME,
			snapshots,
		),
		autoRefresh(view, tree),
	);

	registerCommands(context, store, tree, logs);
}

export function deactivate() {}

const autoRefresh = (
	view: vscode.TreeView<unknown>,
	tree: OpenhostTree,
): vscode.Disposable => {
	let timer: NodeJS.Timeout | undefined;
	const schedule = () => {
		clearInterval(timer);
		const seconds = vscode.workspace
			.getConfiguration("openhost")
			.get<number>("refreshInterval", 30);
		if (seconds > 0) {
			timer = setInterval(() => {
				if (view.visible) tree.refresh();
			}, seconds * 1000);
		}
	};
	schedule();
	const listener = vscode.workspace.onDidChangeConfiguration((e) => {
		if (e.affectsConfiguration("openhost.refreshInterval")) schedule();
	});
	return new vscode.Disposable(() => {
		clearInterval(timer);
		listener.dispose();
	});
};
