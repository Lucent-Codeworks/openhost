import {
	AUDIT_LOG_EXPORT_LIMIT,
	exportAuditLogsCsv,
	findAuditLogs,
} from "@dokploy/server";
import { AUDIT_ACTIONS, AUDIT_RESOURCE_TYPES } from "@dokploy/server/db/schema";
import { z } from "zod";
import { createTRPCRouter, withPermission } from "@/server/api/trpc";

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
});
