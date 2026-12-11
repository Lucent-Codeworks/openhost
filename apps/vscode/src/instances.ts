import { randomUUID } from "node:crypto";
import * as vscode from "vscode";
import { OpenhostClient } from "./client";

export interface Instance {
	id: string;
	name: string;
	url: string;
}

const STATE_KEY = "openhost.instances";
const secretKey = (id: string) => `openhost.apiKey.${id}`;

export class InstanceStore {
	private readonly clients = new Map<string, OpenhostClient>();
	private readonly changed = new vscode.EventEmitter<void>();
	readonly onDidChange = this.changed.event;

	constructor(private readonly context: vscode.ExtensionContext) {
		// Another window may rotate a key; drop the cached client so the next call uses it.
		context.secrets.onDidChange((e) => {
			if (e.key.startsWith("openhost.apiKey.")) {
				this.clients.delete(e.key.slice("openhost.apiKey.".length));
				this.changed.fire();
			}
		});
	}

	list(): Instance[] {
		return this.context.globalState.get<Instance[]>(STATE_KEY, []);
	}

	get(id: string): Instance | undefined {
		return this.list().find((i) => i.id === id);
	}

	async add(name: string, url: string, apiKey: string): Promise<Instance> {
		const instance = { id: randomUUID(), name, url: url.replace(/\/+$/, "") };
		await this.context.secrets.store(secretKey(instance.id), apiKey);
		await this.context.globalState.update(STATE_KEY, [
			...this.list(),
			instance,
		]);
		this.changed.fire();
		return instance;
	}

	async setApiKey(id: string, apiKey: string): Promise<void> {
		this.clients.delete(id);
		await this.context.secrets.store(secretKey(id), apiKey);
		this.changed.fire();
	}

	async remove(id: string): Promise<void> {
		this.clients.delete(id);
		await this.context.secrets.delete(secretKey(id));
		await this.context.globalState.update(
			STATE_KEY,
			this.list().filter((i) => i.id !== id),
		);
		this.changed.fire();
	}

	async client(id: string): Promise<OpenhostClient> {
		const cached = this.clients.get(id);
		if (cached) return cached;
		const instance = this.get(id);
		if (!instance) throw new Error("This openhost instance was removed.");
		const apiKey = await this.context.secrets.get(secretKey(id));
		if (!apiKey) {
			throw new Error(
				`No API key stored for ${instance.name}. Use Replace API Key to add one.`,
			);
		}
		const client = new OpenhostClient(instance.url, apiKey);
		this.clients.set(id, client);
		return client;
	}
}
