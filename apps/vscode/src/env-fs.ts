import * as vscode from "vscode";
import type { InstanceStore } from "./instances";
import { idInput, KINDS, type ServiceKind, type ServiceRef } from "./services";

export const ENV_SCHEME = "openhost-env";

export const envUri = (s: ServiceRef) =>
	vscode.Uri.from({
		scheme: ENV_SCHEME,
		authority: s.instanceId,
		path: `/${s.kind}/${s.id}/${s.name.replace(/[^\w.-]+/g, "-")}.env`,
	});

const parse = (uri: vscode.Uri) => {
	const [, kind, id] = uri.path.split("/");
	if (!kind || !id || !(kind in KINDS)) {
		throw vscode.FileSystemError.FileNotFound(uri);
	}
	return { instanceId: uri.authority, kind: kind as ServiceKind, id };
};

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

	constructor(private readonly store: InstanceStore) {}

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
		const record = await this.load(uri);
		return new TextEncoder().encode(record.env ?? "");
	}

	async writeFile(uri: vscode.Uri, content: Uint8Array): Promise<void> {
		const { instanceId, kind, id } = parse(uri);
		const client = await this.store.client(instanceId);
		const env = new TextDecoder().decode(content);

		if (kind === "application") {
			// saveEnvironment replaces build args and secrets too, so carry the current ones over.
			const current = await this.load(uri);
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

		this.mtimes.set(uri.toString(), Date.now());
		this.emitter.fire([{ type: vscode.FileChangeType.Changed, uri }]);
		vscode.window.setStatusBarMessage(
			"$(check) openhost: environment saved. Redeploy to apply it.",
			5000,
		);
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
