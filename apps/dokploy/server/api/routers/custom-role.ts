import {
	CUSTOM_ROLE_RESOURCES,
	createCustomRole,
	deleteCustomRole,
	listCustomRoles,
	updateCustomRole,
} from "@dokploy/server";
import { statements } from "@dokploy/server/lib/access-control";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
	createTRPCRouter,
	protectedProcedure,
	requireSensitiveVerification,
	withAnyPermission,
} from "@/server/api/trpc";
import { audit } from "@/server/api/utils/audit";

const roleInput = z.object({
	role: z.string().min(1).max(50),
	permissions: z.record(z.string(), z.array(z.string())),
	allowedDomains: z.array(z.string().max(253)).max(50).default([]),
	requireHttps: z.boolean().default(false),
});

const roleManagerProcedure = protectedProcedure
	.use(async ({ ctx, next }) => {
		if (ctx.user.role !== "owner" && ctx.user.role !== "admin") {
			throw new TRPCError({
				code: "FORBIDDEN",
				message: "Only owners and admins can manage roles",
			});
		}
		return next();
	})
	.use(requireSensitiveVerification);

export const customRoleRouter = createTRPCRouter({
	all: withAnyPermission("member", ["read", "create", "update"]).query(
		({ ctx }) => listCustomRoles(ctx.session.activeOrganizationId),
	),
	catalog: protectedProcedure.query(() =>
		CUSTOM_ROLE_RESOURCES.map((resource) => ({
			resource,
			actions: [...statements[resource]] as string[],
		})),
	),
	create: roleManagerProcedure
		.input(roleInput)
		.mutation(async ({ ctx, input }) => {
			const role = await createCustomRole(
				ctx.session.activeOrganizationId,
				input,
			);
			await audit(ctx, {
				action: "create",
				resourceType: "customRole",
				resourceName: role,
				metadata: {
					permissions: input.permissions,
					allowedDomains: input.allowedDomains,
					requireHttps: input.requireHttps,
				},
			});
			return { role };
		}),
	update: roleManagerProcedure
		.input(roleInput.extend({ currentRole: z.string().min(1) }))
		.mutation(async ({ ctx, input }) => {
			const { currentRole, ...values } = input;
			const role = await updateCustomRole(
				ctx.session.activeOrganizationId,
				currentRole,
				values,
			);
			await audit(ctx, {
				action: "update",
				resourceType: "customRole",
				resourceName: role,
				metadata: {
					...(role !== currentRole ? { renamedFrom: currentRole } : {}),
					permissions: values.permissions,
					allowedDomains: values.allowedDomains,
					requireHttps: values.requireHttps,
				},
			});
			return { role };
		}),
	delete: roleManagerProcedure
		.input(z.object({ role: z.string().min(1) }))
		.mutation(async ({ ctx, input }) => {
			await deleteCustomRole(ctx.session.activeOrganizationId, input.role);
			await audit(ctx, {
				action: "delete",
				resourceType: "customRole",
				resourceName: input.role,
			});
			return true;
		}),
});
