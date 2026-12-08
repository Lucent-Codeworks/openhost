import { db } from "@dokploy/server/db";
import { account, scimProvider, ssoProvider } from "@dokploy/server/db/schema";
import { TRPCError } from "@trpc/server";
import { and, count, eq, inArray } from "drizzle-orm";
import { parseSsoDomains } from "./sso";

export const listScimProviders = async (organizationId: string) => {
	const providers = await db.query.scimProvider.findMany({
		where: eq(scimProvider.organizationId, organizationId),
		columns: { providerId: true },
	});
	if (providers.length === 0) return [];
	const ids = providers.map((p) => p.providerId);
	const counts = await db
		.select({ providerId: account.providerId, total: count() })
		.from(account)
		.where(inArray(account.providerId, ids))
		.groupBy(account.providerId);
	return providers
		.map((p) => ({
			providerId: p.providerId,
			provisionedUsers:
				counts.find((c) => c.providerId === p.providerId)?.total ?? 0,
		}))
		.sort((a, b) => a.providerId.localeCompare(b.providerId));
};

export const findOrganizationScimProvider = async (
	organizationId: string,
	providerId: string,
) => {
	const row = await db.query.scimProvider.findFirst({
		where: and(
			eq(scimProvider.organizationId, organizationId),
			eq(scimProvider.providerId, providerId),
		),
	});
	if (!row) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "SCIM connection not found",
		});
	}
	return row;
};

/** A provider id names one connection on the whole instance, so another organization's id cannot be reused. */
export const assertScimProviderIdAvailable = async (
	organizationId: string,
	providerId: string,
) => {
	const existing = await db.query.scimProvider.findFirst({
		where: eq(scimProvider.providerId, providerId),
		columns: { organizationId: true },
	});
	if (existing && existing.organizationId !== organizationId) {
		throw new TRPCError({
			code: "CONFLICT",
			message: "This connection name is already in use",
		});
	}
};

/** Revokes the token. Provisioned users keep their accounts, so a new token with the same name resumes syncing them. */
export const revokeScimProvider = async (
	organizationId: string,
	providerId: string,
) => {
	await findOrganizationScimProvider(organizationId, providerId);
	await db
		.delete(scimProvider)
		.where(
			and(
				eq(scimProvider.organizationId, organizationId),
				eq(scimProvider.providerId, providerId),
			),
		);
};

/**
 * SCIM users can only sign in through SSO, so provisioning is limited to the
 * organization's verified SSO domains. Otherwise an organization could reserve
 * someone else's email ahead of their own sign-in.
 */
export const isEmailAllowedForScim = async (
	organizationId: string | null | undefined,
	email: string,
) => {
	if (!organizationId) return false;
	const emailDomain = email.split("@")[1]?.trim().toLowerCase();
	if (!emailDomain) return false;
	const providers = await db.query.ssoProvider.findMany({
		where: and(
			eq(ssoProvider.organizationId, organizationId),
			eq(ssoProvider.domainVerified, true),
		),
		columns: { domain: true },
	});
	return providers.some((p) =>
		parseSsoDomains(p.domain).some(
			(d) => emailDomain === d || emailDomain.endsWith(`.${d}`),
		),
	);
};
