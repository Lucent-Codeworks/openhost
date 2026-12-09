import {
	configureForwardAuthGate,
	findDomainById,
	findPreviewDeploymentById,
	findServerById,
	getDomainForwardAuthStatus,
	getForwardAuthGateStatus,
	isInstanceOwner,
	removeForwardAuthGate,
	setApplicationSsoAllowlist,
	setDomainForwardAuth,
	setPreviewForwardAuth,
} from "@dokploy/server";
import { db } from "@dokploy/server/db";
import {
	apiForwardAuthDomainTarget,
	apiForwardAuthServerTarget,
	apiSetForwardAuthSettings,
	apiSetPreviewForwardAuth,
	apiSetSsoAllowlist,
	server,
} from "@dokploy/server/db/schema";
import { checkServicePermissionAndAccess } from "@dokploy/server/services/permission";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
	createTRPCRouter,
	protectedProcedure,
	requireSensitiveVerification,
} from "@/server/api/trpc";
import { audit } from "@/server/api/utils/audit";

type Ctx = Parameters<typeof checkServicePermissionAndAccess>[0];

const isOwnerOrAdmin = (role: string) => role === "owner" || role === "admin";

/**
 * The Dokploy server's gate serves every organization on the instance, so only
 * the instance owner manages it. A remote server's gate belongs to its organization.
 */
const assertCanManageGate = async (
	ctx: Ctx & { user: { role: string } },
	serverId: string | null,
) => {
	if (!isOwnerOrAdmin(ctx.user.role)) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only owners and admins can manage application authentication",
		});
	}
	if (serverId === null) {
		if (!(await isInstanceOwner(ctx.user.id))) {
			throw new TRPCError({
				code: "FORBIDDEN",
				message:
					"Only the instance owner can manage authentication on the Dokploy server",
			});
		}
		return;
	}
	const target = await findServerById(serverId);
	if (target.organizationId !== ctx.session.activeOrganizationId) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Server not found" });
	}
};

const assertDomainAccess = async (ctx: Ctx, domainId: string) => {
	const domain = await findDomainById(domainId);
	const applicationId =
		domain.applicationId ??
		(domain.previewDeploymentId
			? (await findPreviewDeploymentById(domain.previewDeploymentId))
					.applicationId
			: null);
	if (!applicationId) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "SSO protection is only available for application domains",
		});
	}
	await checkServicePermissionAndAccess(ctx, applicationId, {
		domain: ["create"],
	});
	return domain;
};

const gateManagerProcedure = protectedProcedure.use(
	requireSensitiveVerification,
);

export const forwardAuthRouter = createTRPCRouter({
	listGates: protectedProcedure.query(async ({ ctx }) => {
		if (!isOwnerOrAdmin(ctx.user.role)) {
			throw new TRPCError({ code: "FORBIDDEN" });
		}
		const servers = await db.query.server.findMany({
			where: eq(server.organizationId, ctx.session.activeOrganizationId),
			columns: { serverId: true, name: true, ipAddress: true },
			orderBy: (s, { asc }) => [asc(s.name)],
		});
		const owner = await isInstanceOwner(ctx.user.id);
		const targets = [
			...(owner
				? [{ serverId: null, name: "Dokploy server", ipAddress: null }]
				: []),
			...servers,
		];
		return Promise.all(
			targets.map(async (t) => ({
				...t,
				gate: await getForwardAuthGateStatus(t.serverId),
			})),
		);
	}),

	configureGate: gateManagerProcedure
		.input(apiSetForwardAuthSettings.extend({ providerId: z.string().min(1) }))
		.mutation(async ({ ctx, input }) => {
			await assertCanManageGate(ctx, input.serverId);
			await configureForwardAuthGate({
				...input,
				organizationId: ctx.session.activeOrganizationId,
			});
			await audit(ctx, {
				action: "update",
				resourceType: "settings",
				resourceName: "application-authentication",
				metadata: {
					serverId: input.serverId,
					authDomain: input.authDomain,
					providerId: input.providerId,
				},
			});
			return true;
		}),

	removeGate: gateManagerProcedure
		.input(apiForwardAuthServerTarget)
		.mutation(async ({ ctx, input }) => {
			await assertCanManageGate(ctx, input.serverId);
			await removeForwardAuthGate(input.serverId);
			await audit(ctx, {
				action: "delete",
				resourceType: "settings",
				resourceName: "application-authentication",
				metadata: { serverId: input.serverId },
			});
			return true;
		}),

	status: protectedProcedure
		.input(apiForwardAuthDomainTarget)
		.query(async ({ ctx, input }) => {
			await assertDomainAccess(ctx, input.domainId);
			return getDomainForwardAuthStatus(input.domainId);
		}),

	enable: protectedProcedure
		.input(apiForwardAuthDomainTarget)
		.mutation(async ({ ctx, input }) => {
			await assertDomainAccess(ctx, input.domainId);
			const domain = await setDomainForwardAuth(input.domainId, true);
			await audit(ctx, {
				action: "update",
				resourceType: "domain",
				resourceId: domain.domainId,
				resourceName: domain.host,
				metadata: { forwardAuthEnabled: true },
			});
			return true;
		}),

	disable: protectedProcedure
		.input(apiForwardAuthDomainTarget)
		.mutation(async ({ ctx, input }) => {
			await assertDomainAccess(ctx, input.domainId);
			const domain = await setDomainForwardAuth(input.domainId, false);
			await audit(ctx, {
				action: "update",
				resourceType: "domain",
				resourceId: domain.domainId,
				resourceName: domain.host,
				metadata: { forwardAuthEnabled: false },
			});
			return true;
		}),

	setAllowlist: protectedProcedure
		.input(apiSetSsoAllowlist)
		.mutation(async ({ ctx, input }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				domain: ["create"],
			});
			await setApplicationSsoAllowlist(input.applicationId, input);
			await audit(ctx, {
				action: "update",
				resourceType: "application",
				resourceId: input.applicationId,
				resourceName: "sso-allowlist",
				metadata: {
					emails: input.emails,
					groups: input.groups,
					emailDomains: input.emailDomains,
				},
			});
			return true;
		}),

	setPreviewEnabled: protectedProcedure
		.input(apiSetPreviewForwardAuth)
		.mutation(async ({ ctx, input }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				domain: ["create"],
			});
			await setPreviewForwardAuth(input.applicationId, input.enabled);
			await audit(ctx, {
				action: "update",
				resourceType: "application",
				resourceId: input.applicationId,
				resourceName: "preview-sso",
				metadata: { previewForwardAuthEnabled: input.enabled },
			});
			return true;
		}),
});
