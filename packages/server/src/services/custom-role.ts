import { TRPCError } from "@trpc/server";
import { and, count, eq } from "drizzle-orm";
import { db } from "../db";
import {
	invitation,
	member,
	organization,
	organizationRole,
} from "../db/schema";
import { statements } from "../lib/access-control";
import { DOMAIN_PATTERN_REGEX } from "./permission";

type Statements = typeof statements;
type Resource = keyof Statements;

export const STATIC_ROLES = ["owner", "admin", "member"] as const;

// Granting these would let a custom role delete the organization or edit roles, including its own.
const RESERVED_RESOURCES = new Set<Resource>(["organization", "ac"]);

export const CUSTOM_ROLE_RESOURCES = (
	Object.keys(statements) as Resource[]
).filter((resource) => !RESERVED_RESOURCES.has(resource));

export const ROLE_NAME_REGEX = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,49}$/;

export type RolePermissions = Partial<Record<Resource, string[]>>;

export interface CustomRoleInput {
	role: string;
	permissions: RolePermissions;
	allowedDomains: string[];
	requireHttps: boolean;
}

const isStaticRole = (role: string) =>
	(STATIC_ROLES as readonly string[]).includes(role.toLowerCase());

const badRequest = (message: string) =>
	new TRPCError({ code: "BAD_REQUEST", message });

const normalizePermissions = (permissions: RolePermissions) => {
	const result: RolePermissions = {};
	for (const [resource, actions] of Object.entries(permissions)) {
		if (!actions?.length) continue;
		if (!CUSTOM_ROLE_RESOURCES.includes(resource as Resource)) {
			throw badRequest(`"${resource}" cannot be granted to a custom role`);
		}
		const allowed = statements[resource as Resource] as readonly string[];
		const invalid = actions.filter((action) => !allowed.includes(action));
		if (invalid.length > 0) {
			throw badRequest(`Unknown ${resource} actions: ${invalid.join(", ")}`);
		}
		result[resource as Resource] = allowed.filter((a) => actions.includes(a));
	}
	return result;
};

const normalizeInput = (input: CustomRoleInput) => {
	const role = input.role.trim();
	if (!ROLE_NAME_REGEX.test(role)) {
		throw badRequest(
			"Role names use letters, numbers, spaces, - or _ (up to 50 characters)",
		);
	}
	if (isStaticRole(role)) {
		throw badRequest(`"${role}" is a built-in role`);
	}
	const allowedDomains = [
		...new Set(input.allowedDomains.map((d) => d.trim().toLowerCase())),
	].filter(Boolean);
	const invalidDomain = allowedDomains.find(
		(d) => !DOMAIN_PATTERN_REGEX.test(d),
	);
	if (invalidDomain) {
		throw badRequest(
			`"${invalidDomain}" is not a wildcard domain like *.example.com`,
		);
	}
	return {
		role,
		permission: JSON.stringify(normalizePermissions(input.permissions)),
		allowedDomains: allowedDomains.length > 0 ? allowedDomains : null,
		requireHttps: input.requireHttps,
	};
};

const roleExists = async (organizationId: string, role: string) => {
	const row = await db.query.organizationRole.findFirst({
		where: and(
			eq(organizationRole.organizationId, organizationId),
			eq(organizationRole.role, role),
		),
		columns: { id: true },
	});
	return !!row;
};

export const listCustomRoles = async (organizationId: string) => {
	const [rows, memberCounts] = await Promise.all([
		db.query.organizationRole.findMany({
			where: eq(organizationRole.organizationId, organizationId),
			orderBy: (t, { asc }) => [asc(t.role), asc(t.createdAt)],
		}),
		db
			.select({ role: member.role, members: count() })
			.from(member)
			.where(eq(member.organizationId, organizationId))
			.groupBy(member.role),
	]);
	const membersByRole = new Map(memberCounts.map((r) => [r.role, r.members]));

	// A role may span several rows (created elsewhere); merge them the same way resolveRole does.
	const roles = new Map<
		string,
		{
			role: string;
			permissions: Record<string, string[]>;
			allowedDomains: string[];
			requireHttps: boolean;
			memberCount: number;
			createdAt: Date;
		}
	>();
	for (const row of rows) {
		const entry = roles.get(row.role) ?? {
			role: row.role,
			permissions: {},
			allowedDomains: [],
			requireHttps: false,
			memberCount: membersByRole.get(row.role) ?? 0,
			createdAt: row.createdAt,
		};
		const parsed = JSON.parse(row.permission) as Record<string, string[]>;
		for (const [resource, actions] of Object.entries(parsed)) {
			entry.permissions[resource] = [
				...new Set([...(entry.permissions[resource] ?? []), ...actions]),
			];
		}
		entry.allowedDomains = [
			...new Set([...entry.allowedDomains, ...(row.allowedDomains ?? [])]),
		];
		entry.requireHttps ||= row.requireHttps;
		roles.set(row.role, entry);
	}
	return [...roles.values()];
};

export const createCustomRole = async (
	organizationId: string,
	input: CustomRoleInput,
) => {
	const values = normalizeInput(input);
	if (await roleExists(organizationId, values.role)) {
		throw new TRPCError({
			code: "CONFLICT",
			message: `A role named "${values.role}" already exists`,
		});
	}
	await db.insert(organizationRole).values({ organizationId, ...values });
	return values.role;
};

export const updateCustomRole = async (
	organizationId: string,
	currentRole: string,
	input: CustomRoleInput,
) => {
	const values = normalizeInput(input);
	if (!(await roleExists(organizationId, currentRole))) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Role not found" });
	}
	const renamed = values.role !== currentRole;
	if (renamed && (await roleExists(organizationId, values.role))) {
		throw new TRPCError({
			code: "CONFLICT",
			message: `A role named "${values.role}" already exists`,
		});
	}

	await db.transaction(async (tx) => {
		await tx
			.delete(organizationRole)
			.where(
				and(
					eq(organizationRole.organizationId, organizationId),
					eq(organizationRole.role, currentRole),
				),
			);
		await tx.insert(organizationRole).values({ organizationId, ...values });
		if (!renamed) return;
		await tx
			.update(member)
			.set({ role: values.role })
			.where(
				and(
					eq(member.organizationId, organizationId),
					eq(member.role, currentRole),
				),
			);
		await tx
			.update(invitation)
			.set({ role: values.role })
			.where(
				and(
					eq(invitation.organizationId, organizationId),
					eq(invitation.role, currentRole),
					eq(invitation.status, "pending"),
				),
			);
		await tx
			.update(organization)
			.set({ defaultRole: values.role })
			.where(
				and(
					eq(organization.id, organizationId),
					eq(organization.defaultRole, currentRole),
				),
			);
	});
	return values.role;
};

export const deleteCustomRole = async (
	organizationId: string,
	role: string,
) => {
	if (!(await roleExists(organizationId, role))) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Role not found" });
	}
	const [[assigned], [invited], org] = await Promise.all([
		db
			.select({ total: count() })
			.from(member)
			.where(
				and(eq(member.organizationId, organizationId), eq(member.role, role)),
			),
		db
			.select({ total: count() })
			.from(invitation)
			.where(
				and(
					eq(invitation.organizationId, organizationId),
					eq(invitation.role, role),
					eq(invitation.status, "pending"),
				),
			),
		db.query.organization.findFirst({
			where: eq(organization.id, organizationId),
			columns: { defaultRole: true },
		}),
	]);
	if ((assigned?.total ?? 0) > 0) {
		throw badRequest(
			`${assigned?.total} member(s) still have this role. Change their role first.`,
		);
	}
	if ((invited?.total ?? 0) > 0) {
		throw badRequest(
			`${invited?.total} pending invitation(s) use this role. Cancel them first.`,
		);
	}
	if (org?.defaultRole === role) {
		throw badRequest(
			"This is the organization's default role. Choose another default first.",
		);
	}
	await db
		.delete(organizationRole)
		.where(
			and(
				eq(organizationRole.organizationId, organizationId),
				eq(organizationRole.role, role),
			),
		);
};

/** The role new members get: the organization's default if it still exists, otherwise member. */
export const getDefaultMemberRole = async (organizationId: string) => {
	const org = await db.query.organization.findFirst({
		where: eq(organization.id, organizationId),
		columns: { defaultRole: true },
	});
	const defaultRole = org?.defaultRole;
	if (!defaultRole || defaultRole.toLowerCase() === "owner") return "member";
	if (isStaticRole(defaultRole)) return defaultRole.toLowerCase();
	return (await roleExists(organizationId, defaultRole))
		? defaultRole
		: "member";
};
