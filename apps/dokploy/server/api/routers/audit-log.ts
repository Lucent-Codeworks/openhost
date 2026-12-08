import {
	AUDIT_LOG_EXPORT_LIMIT,
	AUDIT_LOG_MAX_RETENTION_DAYS,
	exportAuditLogsCsv,
	findAuditLogs,
	getAuditLogRetention,
	setAuditLogRetention,
} from "@dokploy/server";
import { AUDIT_ACTIONS, AUDIT_RESOURCE_TYPES } from "@dokploy/server/db/schema";
import { z } from "zod";
import {
	createTRPCRouter,
	requireSensitiveVerification,
	withPermission,
} from "@/server/api/trpc";
import { audit } from "@/server/api/utils/audit";

const filtersSchema = z.object({
	action: z.enum(AUDIT_ACTIONS).optional(),
	resourceType: z.enum(AUDIT_RESOURCE_TYPES).optional(),
	search: z.string().max(200).optional(),
	from: z.date().optional(),
	to: z.date().optional(),
});

export const auditLogRouter = createTRPCRouter({
	filterOptions: withPermission("auditLog", "read").query(() => ({
		actions: AUDIT_ACTIONS,
		resourceTypes: AUDIT_RESOURCE_TYPES,
	})),
	all: withPermission("auditLog", "read")
		.input(
			filtersSchema.extend({
				pageIndex: z.number().int().min(0).default(0),
				pageSize: z.number().int().min(1).max(100).default(25),
			}),
		)
		.query(async ({ ctx, input }) => {
			const { pageIndex, pageSize, ...filters } = input;
			return findAuditLogs(
				{ ...filters, organizationId: ctx.session.activeOrganizationId },
				{ limit: pageSize, offset: pageIndex * pageSize },
			);
		}),
	export: withPermission("auditLog", "read")
		.input(filtersSchema)
		.query(async ({ ctx, input }) => {
			const result = await exportAuditLogsCsv({
				...input,
				organizationId: ctx.session.activeOrganizationId,
			});
			return { ...result, limit: AUDIT_LOG_EXPORT_LIMIT };
		}),
	getRetention: withPermission("auditLog", "read").query(async ({ ctx }) => ({
		retentionDays: await getAuditLogRetention(ctx.session.activeOrganizationId),
	})),
	updateRetention: withPermission("organization", "update")
		.use(requireSensitiveVerification)
		.input(
			z.object({
				retentionDays: z
					.number()
					.int()
					.min(1)
					.max(AUDIT_LOG_MAX_RETENTION_DAYS)
					.nullable(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const organizationId = ctx.session.activeOrganizationId;
			const previous = await getAuditLogRetention(organizationId);
			await setAuditLogRetention(organizationId, input.retentionDays);
			await audit(ctx, {
				action: "update",
				resourceType: "organization",
				resourceId: organizationId,
				resourceName: "Audit log retention",
				metadata: {
					previousRetentionDays: previous,
					retentionDays: input.retentionDays,
				},
			});
			return { retentionDays: input.retentionDays };
		}),
});
