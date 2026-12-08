import {
	and,
	count,
	desc,
	eq,
	gte,
	ilike,
	lte,
	or,
	type SQL,
	sql,
} from "drizzle-orm";
import { db } from "../db";
import {
	type AuditAction,
	type AuditResourceType,
	auditLog,
	organization,
} from "../db/schema";
import { redactAuditValue } from "../lib/audit-stream";

export interface CreateAuditLogInput {
	organizationId: string | null;
	userId: string | null;
	userEmail: string;
	userRole: string;
	action: AuditAction;
	resourceType: AuditResourceType;
	resourceId?: string;
	resourceName?: string;
	requestId?: string;
	metadata?: Record<string, unknown>;
}

// Audit writes ride along with the action being audited, so a failed write must never fail that action.
export const createAuditLog = async (input: CreateAuditLogInput) => {
	const { metadata, requestId, ...entry } = input;
	const details =
		metadata || requestId
			? JSON.stringify(redactAuditValue({ ...metadata, requestId }))
			: null;
	try {
		await db.insert(auditLog).values({ ...entry, metadata: details });
	} catch (error) {
		console.error("[audit-log] Failed to write audit entry:", error);
	}
};

export interface AuditLogFilters {
	organizationId: string;
	action?: AuditAction;
	resourceType?: AuditResourceType;
	search?: string;
	from?: Date;
	to?: Date;
}

const buildWhere = (filters: AuditLogFilters) => {
	const conditions: SQL[] = [
		eq(auditLog.organizationId, filters.organizationId),
	];
	if (filters.action) conditions.push(eq(auditLog.action, filters.action));
	if (filters.resourceType) {
		conditions.push(eq(auditLog.resourceType, filters.resourceType));
	}
	if (filters.from) conditions.push(gte(auditLog.createdAt, filters.from));
	if (filters.to) conditions.push(lte(auditLog.createdAt, filters.to));
	const search = filters.search?.trim();
	if (search) {
		const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
		const match = or(
			ilike(auditLog.userEmail, pattern),
			ilike(auditLog.resourceName, pattern),
			ilike(auditLog.resourceId, pattern),
		);
		if (match) conditions.push(match);
	}
	return and(...conditions);
};

export const findAuditLogs = async (
	filters: AuditLogFilters,
	page: { limit: number; offset: number },
) => {
	const where = buildWhere(filters);
	const [items, [totals]] = await Promise.all([
		db
			.select()
			.from(auditLog)
			.where(where)
			.orderBy(desc(auditLog.createdAt), desc(auditLog.id))
			.limit(page.limit)
			.offset(page.offset),
		db.select({ total: count() }).from(auditLog).where(where),
	]);
	return { items, total: totals?.total ?? 0 };
};

export const AUDIT_LOG_EXPORT_LIMIT = 10_000;

const csvCell = (value: unknown) => {
	if (value === null || value === undefined) return "";
	let text = value instanceof Date ? value.toISOString() : String(value);
	// Leading =, +, - or @ make spreadsheet apps evaluate the cell as a formula.
	if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
	return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const exportAuditLogsCsv = async (filters: AuditLogFilters) => {
	const rows = await db
		.select()
		.from(auditLog)
		.where(buildWhere(filters))
		.orderBy(desc(auditLog.createdAt), desc(auditLog.id))
		.limit(AUDIT_LOG_EXPORT_LIMIT);
	const columns = [
		"createdAt",
		"userEmail",
		"userRole",
		"action",
		"resourceType",
		"resourceId",
		"resourceName",
		"metadata",
	] as const;
	const lines = [
		columns.join(","),
		...rows.map((row) => columns.map((key) => csvCell(row[key])).join(",")),
	];
	return { csv: lines.join("\n"), count: rows.length };
};

export const AUDIT_LOG_MAX_RETENTION_DAYS = 3650;

export const getAuditLogRetention = async (organizationId: string) => {
	const org = await db.query.organization.findFirst({
		where: eq(organization.id, organizationId),
		columns: { auditLogRetentionDays: true },
	});
	return org?.auditLogRetentionDays ?? null;
};

export const setAuditLogRetention = async (
	organizationId: string,
	retentionDays: number | null,
) => {
	await db
		.update(organization)
		.set({ auditLogRetentionDays: retentionDays })
		.where(eq(organization.id, organizationId));
};

/** Deletes entries older than each organization's retention period and returns how many were removed. */
export const pruneAuditLogs = async () => {
	const result = await db.execute(sql`
		DELETE FROM ${auditLog}
		USING ${organization}
		WHERE ${auditLog.organizationId} = ${organization.id}
			AND ${organization.auditLogRetentionDays} IS NOT NULL
			AND ${auditLog.createdAt} < now() - make_interval(days => ${organization.auditLogRetentionDays})
	`);
	return result.count;
};
