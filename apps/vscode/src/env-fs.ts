import * as vscode from "vscode";
import type { InstanceStore } from "./instances";
import {
	idInput,
	KINDS,
	type ServiceKind,
	type ServiceRef,
	type ServiceTarget,
} from "./services";

export const ENV_SCHEME = "openhost-env";
export const SNAPSHOT_SCHEME = "openhost-env-server";

// The file name is a slug of the service name; keep the real one for messages.
const serviceNames = new Map<string, string>();

export const envUri = (s: ServiceRef) => {
	const uri = vscode.Uri.from({
		scheme: ENV_SCHEME,
		authority: s.instanceId,
		path: `/${s.kind}/${s.id}/${s.name.replace(/[^\w.-]+/g, "-")}.env`,
	});
	serviceNames.set(uri.toString(), s.name);
	return uri;
};

const parse = (uri: vscode.Uri) => {
	const [, kind, id] = uri.path.split("/");
	if (!kind || !id || !(kind in KINDS)) {
		throw vscode.FileSystemError.FileNotFound(uri);
	}
	return { instanceId: uri.authority, kind: kind as ServiceKind, id };
};

const fileName = (uri: vscode.Uri) => uri.path.split("/").pop() ?? uri.path;

/** Read-only copies of the server's variables, shown on the left of a conflict diff. */
export class ServerSnapshots implements vscode.TextDocumentContentProvider {
	private readonly contents = new Map<string, string>();

	provideTextDocumentContent(uri: vscode.Uri): string {
		return this.contents.get(uri.toString()) ?? "";
	}

	async compare(uri: vscode.Uri, onServer: string): Promise<void> {
		// A fresh query per comparison, because VS Code caches documents by URI.
		const snapshot = uri.with({
			scheme: SNAPSHOT_SCHEME,
			query: String(Date.now()),
		});
		this.contents.set(snapshot.toString(), onServer);
		await vscode.commands.executeCommand(
			"vscode.diff",
			snapshot,
			uri,
			`${fileName(uri)}: server ↔ yours`,
		);
	}
}

type ServiceRecord = {
	env: string | null;
	buildArgs?: string | null;
	buildSecrets?: string | null;
	createEnvFile?: boolean;
};

/**
 * Exposes each service's environment variables as an editable `.env` file.
 * Saving the editor writes them back through `<kind>.saveEnvironment`; the
 * change applies on the service's next deploy, same as in the console.
 */
export class EnvFileSystem implements vscode.FileSystemProvider {
	private readonly emitter = new vscode.EventEmitter<
		vscode.FileChangeEvent[]
	>();
	readonly onDidChangeFile = this.emitter.event;
	// VS Code compares mtimes to detect conflicting saves, so they must stay stable between reads.
	private readonly mtimes = new Map<string, number>();
	// What each open file was last read as or saved as, to spot changes made elsewhere since.
	private readonly bases = new Map<string, string>();
	private readonly prompting = new Set<string>();

	constructor(
		private readonly store: InstanceStore,
		private readonly snapshots: ServerSnapshots,
	) {}

	watch(): vscode.Disposable {
		return new vscode.Disposable(() => {});
	}

	async stat(uri: vscode.Uri): Promise<vscode.FileStat> {
		parse(uri);
		const key = uri.toString();
		if (!this.mtimes.has(key)) this.mtimes.set(key, Date.now());
		return {
			type: vscode.FileType.File,
			ctime: 0,
			mtime: this.mtimes.get(key) ?? 0,
			size: 0,
		};
	}

	async readFile(uri: vscode.Uri): Promise<Uint8Array> {
		const env = (await this.load(uri)).env ?? "";
		this.bases.set(uri.toString(), env);
		return new TextEncoder().encode(env);
	}

	async writeFile(uri: vscode.Uri, content: Uint8Array): Promise<void> {
		const { instanceId, kind, id } = parse(uri);
		const client = await this.store.client(instanceId);
		const env = new TextDecoder().decode(content);
		const key = uri.toString();

		const current = await this.load(uri);
		const onServer = current.env ?? "";
		const base = this.bases.get(key);
		if (base !== undefined && onServer !== base && onServer !== env) {
			const choice = await vscode.window.showWarningMessage(
				`${fileName(uri)} was changed on the server after you opened it.`,
				{
					modal: true,
					detail: "Saving now would replace those changes with yours.",
				},
				"Compare",
				"Overwrite",
			);
			if (choice === "Compare") {
				// Once you've seen their changes, saving again is a deliberate overwrite.
				this.bases.set(key, onServer);
				await this.snapshots.compare(uri, onServer);
				throw vscode.FileSystemError.Unavailable(
					"Not saved. Bring over anything you want to keep from the server's version, then save again to replace it.",
				);
			}
			if (choice !== "Overwrite") {
				throw vscode.FileSystemError.Unavailable(
					"Not saved. The variables were changed on the server.",
				);
			}
		}

		if (kind === "application") {
			// saveEnvironment replaces build args and secrets too, so carry the current ones over.
			await client.mutate("application.saveEnvironment", {
				applicationId: id,
				env,
				buildArgs: current.buildArgs ?? null,
				buildSecrets: current.buildSecrets ?? null,
				createEnvFile: current.createEnvFile ?? true,
			});
		} else {
			await client.mutate(`${kind}.saveEnvironment`, {
				...idInput({ kind, id }),
				env,
			});
		}

		this.bases.set(key, env);
		this.mtimes.set(key, Date.now());
		this.emitter.fire([{ type: vscode.FileChangeType.Changed, uri }]);
		this.offerRedeploy(uri);
	}

	private offerRedeploy(uri: vscode.Uri): void {
		const config = vscode.workspace.getConfiguration("openhost");
		if (!config.get("offerRedeployAfterSave", true)) {
			vscode.window.setStatusBarMessage(
				"$(check) openhost: environment saved. Redeploy to apply it.",
				5000,
			);
			return;
		}
		const key = uri.toString();
		// With auto-save on, every pause saves; one open prompt per file is enough.
		if (this.prompting.has(key)) return;
		this.prompting.add(key);

		const { instanceId, kind, id } = parse(uri);
		const target: ServiceTarget = {
			instanceId,
			kind,
			id,
			name: serviceNames.get(key) ?? fileName(uri).replace(/\.env$/, ""),
		};
		const when = KINDS[kind].hasDeployments
			? "on its next deploy"
			: "when it's redeployed, which restarts it";

		// Not awaited: the save finishes now, whatever happens to the prompt.
		void vscode.window
			.showInformationMessage(
				`Saved the variables for ${target.name}. They take effect ${when}.`,
				"Redeploy now",
				"Don't ask again",
			)
			.then((choice) => {
				this.prompting.delete(key);
				if (choice === "Redeploy now") {
					return vscode.commands.executeCommand(
						"openhost.applyEnvironment",
						target,
					);
				}
				if (choice === "Don't ask again") {
					return config.update(
						"offerRedeployAfterSave",
						false,
						vscode.ConfigurationTarget.Global,
					);
				}
			});
	}

	private async load(uri: vscode.Uri): Promise<ServiceRecord> {
		const { instanceId, kind, id } = parse(uri);
		const client = await this.store.client(instanceId);
		return client.query<ServiceRecord>(`${kind}.one`, idInput({ kind, id }));
	}

	readDirectory(): never {
		throw vscode.FileSystemError.NoPermissions();
	}
	createDirectory(): never {
		throw vscode.FileSystemError.NoPermissions();
	}
	delete(): never {
		throw vscode.FileSystemError.NoPermissions();
	}
	rename(): never {
		throw vscode.FileSystemError.NoPermissions();
	}
}
