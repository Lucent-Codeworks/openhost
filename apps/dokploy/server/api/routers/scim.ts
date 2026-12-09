import {
	assertScimProviderIdAvailable,
	auth,
	listScimProviders,
	requestToHeaders,
	revokeScimProvider,
} from "@dokploy/server";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
	createTRPCRouter,
	protectedProcedure,
	requireSensitiveVerification,
} from "@/server/api/trpc";
import { audit } from "@/server/api/utils/audit";

// Kept local: some tests mock @dokploy/server entirely, so nothing from it may be read at import time.
const PROVIDER_ID_REGEX = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;

const ownerOrAdmin = protectedProcedure.use(async ({ ctx, next }) => {
	if (ctx.user.role !== "owner" && ctx.user.role !== "admin") {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only owners and admins can manage SCIM",
		});
	}
	return next();
});

const scimManagerProcedure = ownerOrAdmin.use(requireSensitiveVerification);

const providerIdInput = z.object({
	providerId: z
		.string()
		.regex(PROVIDER_ID_REGEX, "Use 3-50 lowercase letters, numbers and dashes"),
});

export const scimRouter = createTRPCRouter({
	listProviders: ownerOrAdmin.query(({ ctx }) =>
		listScimProviders(ctx.session.activeOrganizationId),
	),

	// Generating again for an existing connection replaces its token.
	generateToken: scimManagerProcedure
		.input(providerIdInput)
		.mutation(async ({ ctx, input }) => {
			const organizationId = ctx.session.activeOrganizationId;
			await assertScimProviderIdAvailable(organizationId, input.providerId);
			try {
				const { scimToken } = await auth.generateSCIMToken({
					body: { providerId: input.providerId, organizationId },
					headers: requestToHeaders(ctx.req),
				});
				await audit(ctx, {
					action: "create",
					resourceType: "scimProvider",
					resourceId: input.providerId,
					resourceName: input.providerId,
				});
				return { scimToken };
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						(error as { body?: { message?: string } })?.body?.message ??
						"Could not generate a SCIM token",
				});
			}
		}),

	revoke: scimManagerProcedure
		.input(z.object({ providerId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			await revokeScimProvider(
				ctx.session.activeOrganizationId,
				input.providerId,
			);
			await audit(ctx, {
				action: "delete",
				resourceType: "scimProvider",
				resourceId: input.providerId,
				resourceName: input.providerId,
			});
			return true;
		}),
});
