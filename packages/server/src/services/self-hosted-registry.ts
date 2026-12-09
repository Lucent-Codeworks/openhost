import { randomBytes } from "node:crypto";
import { db } from "@dokploy/server/db";
import {
	type apiCreateSelfHostedRegistry,
	type apiUpdateSelfHostedRegistry,
	registry,
} from "@dokploy/server/db/schema";
import { TRPCError } from "@trpc/server";
import bcrypt from "bcrypt";
import type { CreateServiceOptions } from "dockerode";
import { eq } from "drizzle-orm";
import { customAlphabet } from "nanoid";
import type { z } from "zod";
import { IS_CLOUD } from "../constants";
import { getRemoteDocker } from "../utils/servers/remote-docker";
import {
	removeTraefikConfig,
	writeAppTraefikConfig,
} from "../utils/traefik/application";
import type { FileConfig } from "../utils/traefik/file-types";
import {
	dockerLogin,
	findRegistryByIdWithCredentials,
	type Registry,
} from "./registry";

const REGISTRY_IMAGE = "registry:3.0.0";
const REGISTRY_PORT = 5000;
const SECRET_LABEL = "openhost.registry";

const shortId = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 8);

type SwarmDocker = Awaited<ReturnType<typeof getRemoteDocker>>;

const isNotFound = (error: unknown) =>
	(error as { statusCode?: number })?.statusCode === 404;

const buildHtpasswd = async (username: string, password: string) =>
	`${username}:${await bcrypt.hash(password, 10)}\n`;

const createHtpasswdSecret = async (
	docker: SwarmDocker,
	appName: string,
	username: string,
	password: string,
) => {
	// Swarm secrets are immutable, so every credential change gets a new one.
	const name = `${appName}-htpasswd-${shortId()}`;
	const content = await buildHtpasswd(username, password);
	const secret = await docker.createSecret({
		Name: name,
		Labels: { [SECRET_LABEL]: appName },
		Data: Buffer.from(content).toString("base64"),
	});
	return { id: secret.id as string, name };
};

const removeSecrets = async (
	docker: SwarmDocker,
	appName: string,
	keepId?: string,
) => {
	const secrets = await docker.listSecrets({
		filters: { label: [`${SECRET_LABEL}=${appName}`] },
	});
	for (const secret of secrets) {
		if (secret.ID === keepId) continue;
		await docker
			.getSecret(secret.ID)
			.remove()
			.catch((error) => {
				console.warn(`Could not remove registry secret ${secret.ID}:`, error);
			});
	}
};

const assertNodeInSwarm = async (docker: SwarmDocker, nodeId: string) => {
	try {
		const node = await docker.getNode(nodeId).inspect();
		if (node.Status?.State !== "ready") {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: `Node ${node.Description?.Hostname ?? nodeId} is not ready`,
			});
		}
	} catch (error) {
		if (error instanceof TRPCError) throw error;
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "The selected node isn't part of this swarm",
		});
	}
};

const buildServiceSpec = (
	appName: string,
	nodeId: string,
	secret: { id: string; name: string },
	httpSecret: string,
): CreateServiceOptions => ({
	Name: appName,
	Labels: { [SECRET_LABEL]: appName },
	TaskTemplate: {
		ContainerSpec: {
			Image: REGISTRY_IMAGE,
			Env: [
				"REGISTRY_STORAGE_DELETE_ENABLED=true",
				"REGISTRY_AUTH=htpasswd",
				"REGISTRY_AUTH_HTPASSWD_REALM=openhost registry",
				"REGISTRY_AUTH_HTPASSWD_PATH=/run/secrets/htpasswd",
				`REGISTRY_HTTP_SECRET=${httpSecret}`,
			],
			Secrets: [
				{
					SecretID: secret.id,
					SecretName: secret.name,
					File: { Name: "htpasswd", UID: "0", GID: "0", Mode: 0o444 },
				},
			],
			Mounts: [
				{
					Type: "volume",
					Source: `${appName}-data`,
					Target: "/var/lib/registry",
				},
			],
		},
		Networks: [{ Target: "dokploy-network" }],
		// The image data lives in a local volume, so the task must stay on
		// the node that holds it.
		Placement: { Constraints: [`node.id==${nodeId}`] },
		RestartPolicy: { Condition: "any" },
	},
	Mode: { Replicated: { Replicas: 1 } },
});

const writeRegistryRoute = async (
	appName: string,
	domain: string,
	serverId: string | null,
) => {
	const config: FileConfig = {
		http: {
			routers: {
				[`${appName}-router`]: {
					rule: `Host(\`${domain}\`)`,
					service: `${appName}-service`,
					entryPoints: ["web"],
					middlewares: ["redirect-to-https"],
				},
				[`${appName}-router-secure`]: {
					rule: `Host(\`${domain}\`)`,
					service: `${appName}-service`,
					entryPoints: ["websecure"],
					tls: { certResolver: "letsencrypt" },
				},
			},
			services: {
				[`${appName}-service`]: {
					loadBalancer: {
						servers: [{ url: `http://${appName}:${REGISTRY_PORT}` }],
						passHostHeader: true,
					},
				},
			},
		},
	};
	await writeAppTraefikConfig(config, appName, serverId);
};

const deployService = async (
	docker: SwarmDocker,
	appName: string,
	nodeId: string,
	username: string,
	password: string,
) => {
	const secret = await createHtpasswdSecret(
		docker,
		appName,
		username,
		password,
	);
	try {
		const service = docker.getService(appName);
		let inspect: Awaited<ReturnType<typeof service.inspect>> | null = null;
		try {
			inspect = await service.inspect();
		} catch (error) {
			if (!isNotFound(error)) throw error;
		}

		// Reusing the HTTP secret keeps in-flight uploads valid across restarts.
		const existingHttpSecret = (
			inspect?.Spec?.TaskTemplate?.ContainerSpec?.Env as string[] | undefined
		)
			?.find((e) => e.startsWith("REGISTRY_HTTP_SECRET="))
			?.slice("REGISTRY_HTTP_SECRET=".length);
		const spec = buildServiceSpec(
			appName,
			nodeId,
			secret,
			existingHttpSecret || randomBytes(32).toString("hex"),
		);

		if (inspect) {
			await service.update({
				version: Number.parseInt(inspect.Version.Index),
				...spec,
			});
		} else {
			await docker.createService(spec);
		}
	} catch (error) {
		await docker
			.getSecret(secret.id)
			.remove()
			.catch(() => {});
		throw error;
	}
	await removeSecrets(docker, appName, secret.id);
};

// A fresh registry needs a few seconds to start and Traefik needs to obtain a
// certificate, so a failed first login is expected and only reported.
const tryLogin = async (reg: Registry, password: string) => {
	try {
		await dockerLogin(
			reg.registryUrl,
			reg.username,
			password,
			reg.swarmServerId,
			30_000,
		);
		return undefined;
	} catch (error) {
		return error instanceof Error ? error.message : "Login failed";
	}
};

export const createSelfHostedRegistry = async (
	input: z.infer<typeof apiCreateSelfHostedRegistry>,
	organizationId: string,
) => {
	if (IS_CLOUD && !input.swarmServerId) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Select a server to host the registry",
		});
	}

	const docker = await getRemoteDocker(input.swarmServerId);
	await assertNodeInSwarm(docker, input.swarmNodeId);

	const appName = `registry-${shortId()}`;
	const created = await db
		.insert(registry)
		.values({
			registryName: input.registryName,
			registryUrl: input.registryUrl,
			username: input.username,
			password: input.password,
			imagePrefix: input.imagePrefix ?? null,
			registryType: "selfHosted",
			swarmServerId: input.swarmServerId,
			swarmNodeId: input.swarmNodeId,
			appName,
			organizationId,
		})
		.returning()
		.then((rows) => rows[0]);

	if (!created) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Couldn't save the registry",
		});
	}

	try {
		await deployService(
			docker,
			appName,
			input.swarmNodeId,
			input.username,
			input.password,
		);
		await writeRegistryRoute(appName, input.registryUrl, input.swarmServerId);
	} catch (error) {
		await teardown(created).catch(() => {});
		await db
			.delete(registry)
			.where(eq(registry.registryId, created.registryId));
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: `Couldn't deploy the registry: ${
				error instanceof Error ? error.message : "unknown error"
			}`,
		});
	}

	const loginWarning = await tryLogin(created, input.password);
	return { registry: created, loginWarning };
};

export const updateSelfHostedRegistry = async (
	input: z.infer<typeof apiUpdateSelfHostedRegistry>,
) => {
	const current = await findRegistryByIdWithCredentials(input.registryId);
	if (current.registryType !== "selfHosted" || !current.appName) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "This registry isn't hosted by openhost",
		});
	}

	const { registryId, ...changes } = input;
	const updated = await db
		.update(registry)
		.set(changes)
		.where(eq(registry.registryId, registryId))
		.returning()
		.then((rows) => rows[0]);

	if (!updated?.appName || !updated.swarmNodeId) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Registry not found" });
	}

	const credentialsChanged =
		updated.username !== current.username ||
		updated.password !== current.password;
	try {
		if (credentialsChanged) {
			const docker = await getRemoteDocker(updated.swarmServerId);
			await deployService(
				docker,
				updated.appName,
				updated.swarmNodeId,
				updated.username,
				updated.password,
			);
		}
		if (updated.registryUrl !== current.registryUrl) {
			await writeRegistryRoute(
				updated.appName,
				updated.registryUrl,
				updated.swarmServerId,
			);
		}
	} catch (error) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: `Saved, but couldn't apply the change to the registry service: ${
				error instanceof Error ? error.message : "unknown error"
			}`,
		});
	}

	const loginWarning =
		credentialsChanged || updated.registryUrl !== current.registryUrl
			? await tryLogin(updated, updated.password)
			: undefined;
	return { registry: updated, loginWarning };
};

type HostedRegistry = Pick<Registry, "appName" | "swarmServerId">;

const teardown = async (reg: HostedRegistry) => {
	if (!reg.appName) return;
	const docker = await getRemoteDocker(reg.swarmServerId);
	try {
		await docker.getService(reg.appName).remove();
	} catch (error) {
		if (!isNotFound(error)) throw error;
	}
	// The secret stays in use until the service's task has stopped.
	await new Promise((resolve) => setTimeout(resolve, 3000));
	await removeSecrets(docker, reg.appName);
	await removeTraefikConfig(reg.appName, reg.swarmServerId);
};

// Removes the service, its secrets and its route. The data volume stays on the
// node so an accidental delete doesn't lose every image.
export const removeSelfHostedRegistryService = async (reg: HostedRegistry) => {
	try {
		await teardown(reg);
	} catch (error) {
		console.error(`Error removing self-hosted registry ${reg.appName}:`, error);
	}
};

export const getSelfHostedRegistryStatus = async (reg: HostedRegistry) => {
	if (!reg.appName) return null;
	try {
		const docker = await getRemoteDocker(reg.swarmServerId);
		const tasks = await docker.listTasks({
			filters: { service: [reg.appName], "desired-state": ["running"] },
		});
		const task = tasks[0];
		return {
			state: (task?.Status?.State as string | undefined) ?? "missing",
			message: (task?.Status?.Err || task?.Status?.Message) as
				| string
				| undefined,
		};
	} catch {
		return { state: "unknown", message: undefined };
	}
};
