import {
	assertServerAccess,
	createRegistry,
	createSelfHostedRegistry,
	dockerLogin,
	findRegistryById,
	findServerById,
	getSelfHostedRegistryStatus,
	IS_CLOUD,
	removeRegistry,
	removeSelfHostedRegistryService,
	updateRegistry,
	updateSelfHostedRegistry,
} from "@dokploy/server";
import { db } from "@dokploy/server/db";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { audit } from "@/server/api/utils/audit";
import {
	apiCreateRegistry,
	apiCreateSelfHostedRegistry,
	apiFindOneRegistry,
	apiRemoveRegistry,
	apiTestRegistry,
	apiTestRegistryById,
	apiUpdateRegistry,
	apiUpdateSelfHostedRegistry,
	registry,
} from "@/server/db/schema";
import {
	createTRPCRouter,
	requireSensitiveVerification,
	withPermission,
} from "../trpc";
export const registryRouter = createTRPCRouter({
	create: withPermission("registry", "create")
		.use(requireSensitiveVerification)
		.input(apiCreateRegistry)
		.mutation(async ({ ctx, input }) => {
			const reg = await createRegistry(input, ctx.session.activeOrganizationId);
			await audit(ctx, {
				action: "create",
				resourceType: "registry",
				resourceId: reg.registryId,
				resourceName: reg.registryName,
			});
			return reg;
		}),
	remove: withPermission("registry", "delete")
		.use(requireSensitiveVerification)
		.input(apiRemoveRegistry)
		.mutation(async ({ ctx, input }) => {
			const registry = await findRegistryById(input.registryId);
			if (registry.organizationId !== ctx.session.activeOrganizationId) {
				throw new TRPCError({
					code: "UNAUTHORIZED",
					message: "You are not allowed to delete this registry",
				});
			}
			await audit(ctx, {
				action: "delete",
				resourceType: "registry",
				resourceId: registry.registryId,
				resourceName: registry.registryName,
			});
			if (registry.registryType === "selfHosted") {
				await removeSelfHostedRegistryService(registry);
			}
			const { password: _password, ...removed } = await removeRegistry(
				input.registryId,
			);
			return removed;
		}),
	update: withPermission("registry", "create")
		.use(requireSensitiveVerification)
		.input(apiUpdateRegistry)
		.mutation(async ({ input, ctx }) => {
			const { registryId, ...rest } = input;
			const registry = await findRegistryById(registryId);
			if (registry.organizationId !== ctx.session.activeOrganizationId) {
				throw new TRPCError({
					code: "UNAUTHORIZED",
					message: "You are not allowed to update this registry",
				});
			}
			if (registry.registryType === "selfHosted") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Use updateSelfHosted for registries hosted by openhost",
				});
			}
			const application = await updateRegistry(registryId, {
				...rest,
			});

			if (!application) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Error updating registry",
				});
			}

			await audit(ctx, {
				action: "update",
				resourceType: "registry",
				resourceId: registryId,
				resourceName: registry.registryName,
			});
			return true;
		}),
	createSelfHosted: withPermission("registry", "create")
		.use(requireSensitiveVerification)
		.input(apiCreateSelfHostedRegistry)
		.mutation(async ({ ctx, input }) => {
			if (input.swarmServerId) {
				await assertServerAccess(ctx.session, input.swarmServerId);
				const target = await findServerById(input.swarmServerId);
				if (target.organizationId !== ctx.session.activeOrganizationId) {
					throw new TRPCError({
						code: "UNAUTHORIZED",
						message: "You don't have access to this server.",
					});
				}
			}
			const { registry: reg, loginWarning } = await createSelfHostedRegistry(
				input,
				ctx.session.activeOrganizationId,
			);
			await audit(ctx, {
				action: "create",
				resourceType: "registry",
				resourceId: reg.registryId,
				resourceName: reg.registryName,
			});
			return { registryId: reg.registryId, loginWarning };
		}),
	updateSelfHosted: withPermission("registry", "create")
		.use(requireSensitiveVerification)
		.input(apiUpdateSelfHostedRegistry)
		.mutation(async ({ ctx, input }) => {
			const existing = await findRegistryById(input.registryId);
			if (existing.organizationId !== ctx.session.activeOrganizationId) {
				throw new TRPCError({
					code: "UNAUTHORIZED",
					message: "You are not allowed to update this registry",
				});
			}
			const { loginWarning } = await updateSelfHostedRegistry({
				...input,
				password: input.password || undefined,
			});
			await audit(ctx, {
				action: "update",
				resourceType: "registry",
				resourceId: existing.registryId,
				resourceName: existing.registryName,
			});
			return { loginWarning };
		}),
	selfHostedStatus: withPermission("registry", "read")
		.input(apiFindOneRegistry)
		.query(async ({ ctx, input }) => {
			const existing = await findRegistryById(input.registryId);
			if (existing.organizationId !== ctx.session.activeOrganizationId) {
				throw new TRPCError({
					code: "UNAUTHORIZED",
					message: "You are not allowed to access this registry",
				});
			}
			if (existing.registryType !== "selfHosted") return null;
			return await getSelfHostedRegistryStatus(existing);
		}),
	all: withPermission("registry", "read").query(async ({ ctx }) => {
		const registryResponse = await db.query.registry.findMany({
			where: eq(registry.organizationId, ctx.session.activeOrganizationId),
			columns: { password: false },
		});
		return registryResponse;
	}),
	one: withPermission("registry", "read")
		.input(apiFindOneRegistry)
		.query(async ({ input, ctx }) => {
			const registry = await findRegistryById(input.registryId);
			if (registry.organizationId !== ctx.session.activeOrganizationId) {
				throw new TRPCError({
					code: "UNAUTHORIZED",
					message: "You are not allowed to access this registry",
				});
			}
			return registry;
		}),
	testRegistry: withPermission("registry", "read")
		.input(apiTestRegistry)
		.mutation(async ({ input, ctx }) => {
			await assertServerAccess(ctx.session, input.serverId ?? null);
			try {
				if (IS_CLOUD && !input.serverId) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "Select a server to test the registry",
					});
				}

				await dockerLogin(
					input.registryUrl,
					input.username,
					input.password,
					input.serverId,
				);

				return true;
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						error instanceof Error
							? error.message
							: "Error testing the registry",
					cause: error,
				});
			}
		}),
	testRegistryById: withPermission("registry", "read")
		.input(apiTestRegistryById)
		.mutation(async ({ input, ctx }) => {
			await assertServerAccess(ctx.session, input.serverId ?? null);
			try {
				const registryData = await db.query.registry.findFirst({
					where: eq(registry.registryId, input.registryId ?? ""),
				});

				if (!registryData) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "Registry not found",
					});
				}

				if (registryData.organizationId !== ctx.session.activeOrganizationId) {
					throw new TRPCError({
						code: "UNAUTHORIZED",
						message: "You are not allowed to test this registry",
					});
				}

				if (IS_CLOUD && !input.serverId) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "Select a server to test the registry",
					});
				}

				await dockerLogin(
					registryData.registryUrl,
					registryData.username,
					registryData.password,
					input.serverId,
				);

				return true;
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						error instanceof Error
							? error.message
							: "Error testing the registry",
					cause: error,
				});
			}
		}),
});
