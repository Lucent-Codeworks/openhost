import { AsyncLocalStorage } from "node:async_hooks";
import { db } from "@dokploy/server/db";
import { account, organization, ssoProvider } from "@dokploy/server/db/schema";
import { TRPCError } from "@trpc/server";
import { and, eq, ne } from "drizzle-orm";

export const SSO_PROVIDER_ID_REGEX = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;
export const SSO_DOMAIN_REGEX =
	/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

type OidcConfig = {
	clientId?: string;
	discoveryEndpoint?: string;
	authorizationEndpoint?: string;
	tokenEndpoint?: string;
	userInfoEndpoint?: string;
	jwksEndpoint?: string;
	scopes?: string[];
	pkce?: boolean;
};

type SamlConfig = {
	entryPoint?: string;
	audience?: string;
	identifierFormat?: string;
	idpMetadata?: { singleSignOnService?: { Location?: string }[] };
};

const parseJson = <T>(value: string | null): T | null => {
	if (!value) return null;
	try {
		return JSON.parse(value) as T;
	} catch {
		return null;
	}
};

const originOf = (url: string | undefined) => {
	if (!url) return null;
	try {
		const { origin } = new URL(url);
		return origin === "null" ? null : origin;
	} catch {
		return null;
	}
};

export const parseSsoDomains = (domain: string) =>
	domain
		.split(",")
		.map((d) => d.trim().toLowerCase())
		.filter(Boolean);

/** Forwards an incoming request's headers, such as the session cookie, to better-auth's server-side API. */
export const requestToHeaders = (req: {
	headers: Record<string, string | string[] | undefined>;
}) => {
	const headers = new Headers();
	for (const [name, value] of Object.entries(req.headers)) {
		if (Array.isArray(value)) {
			for (const v of value) headers.append(name, v);
		} else if (value !== undefined) {
			headers.set(name, value);
		}
	}
	return headers;
};

export const getOrganizationOwnerId = async (organizationId: string) => {
	const org = await db.query.organization.findFirst({
		where: eq(organization.id, organizationId),
		columns: { ownerId: true },
	});
	return org?.ownerId ?? null;
};

// The SSO plugin only talks to identity providers on trusted origins. A provider
// being registered is not stored yet, so its origins are trusted for that call only.
const registrationOrigins = new AsyncLocalStorage<string[]>();

export const withSsoRegistrationOrigins = <T>(
	origins: string[],
	fn: () => Promise<T>,
) => registrationOrigins.run(origins, fn);

const providerOrigins = (row: {
	issuer: string;
	oidcConfig: string | null;
	samlConfig: string | null;
}) => {
	const oidc = parseJson<OidcConfig>(row.oidcConfig);
	const saml = parseJson<SamlConfig>(row.samlConfig);
	return [
		row.issuer,
		oidc?.discoveryEndpoint,
		oidc?.authorizationEndpoint,
		oidc?.tokenEndpoint,
		oidc?.userInfoEndpoint,
		oidc?.jwksEndpoint,
		saml?.entryPoint,
		...(saml?.idpMetadata?.singleSignOnService?.map((s) => s.Location) ?? []),
	]
		.map(originOf)
		.filter((o): o is string => !!o);
};

export const getSsoTrustedOrigins = async () => {
	const rows = await db.query.ssoProvider.findMany({
		columns: { issuer: true, oidcConfig: true, samlConfig: true },
	});
	return [
		...new Set([
			...rows.flatMap(providerOrigins),
			...(registrationOrigins.getStore() ?? []),
		]),
	];
};

const DISCOVERY_ENDPOINT_KEYS = [
	"issuer",
	"authorization_endpoint",
	"token_endpoint",
	"userinfo_endpoint",
	"jwks_uri",
	"end_session_endpoint",
	"revocation_endpoint",
	"introspection_endpoint",
];

/** Origins the plugin will contact while registering an OIDC provider through discovery. */
export const discoverOidcOrigins = async (discoveryUrl: string) => {
	const origin = originOf(discoveryUrl);
	if (!origin) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "The discovery URL is not a valid URL",
		});
	}
	let document: Record<string, unknown>;
	try {
		const response = await fetch(discoveryUrl, {
			signal: AbortSignal.timeout(10_000),
			redirect: "error",
			headers: { accept: "application/json" },
		});
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		document = (await response.json()) as Record<string, unknown>;
	} catch (error) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: `Could not read the OpenID configuration at ${discoveryUrl} (${error instanceof Error ? error.message : "unknown error"})`,
		});
	}
	const origins = DISCOVERY_ENDPOINT_KEYS.map((key) =>
		typeof document[key] === "string" ? originOf(document[key]) : null,
	).filter((o): o is string => !!o);
	return [...new Set([origin, ...origins])];
};

export const listSsoProviders = async (organizationId: string) => {
	const rows = await db.query.ssoProvider.findMany({
		where: eq(ssoProvider.organizationId, organizationId),
		orderBy: (p, { asc }) => [asc(p.createdAt)],
	});
	return rows.map((row) => {
		const oidc = parseJson<OidcConfig>(row.oidcConfig);
		const saml = parseJson<SamlConfig>(row.samlConfig);
		return {
			providerId: row.providerId,
			type: oidc ? ("oidc" as const) : ("saml" as const),
			issuer: row.issuer,
			domains: parseSsoDomains(row.domain),
			domainVerified: row.domainVerified,
			createdAt: row.createdAt,
			oidc: oidc
				? {
						clientId: oidc.clientId ?? "",
						discoveryEndpoint: oidc.discoveryEndpoint ?? "",
						scopes: oidc.scopes ?? [],
						pkce: oidc.pkce ?? true,
					}
				: null,
			saml: saml
				? {
						entryPoint: saml.entryPoint ?? "",
						audience: saml.audience ?? "",
						identifierFormat: saml.identifierFormat ?? "",
					}
				: null,
		};
	});
};

export const findOrganizationSsoProvider = async (
	organizationId: string,
	providerId: string,
) => {
	const row = await db.query.ssoProvider.findFirst({
		where: and(
			eq(ssoProvider.organizationId, organizationId),
			eq(ssoProvider.providerId, providerId),
		),
	});
	if (!row) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Provider not found" });
	}
	return row;
};

/** A domain may belong to one provider only, so email-based sign-in is never ambiguous. */
export const assertSsoDomainsAvailable = async (
	domains: string[],
	exceptProviderId?: string,
) => {
	const rows = await db.query.ssoProvider.findMany({
		where: exceptProviderId
			? ne(ssoProvider.providerId, exceptProviderId)
			: undefined,
		columns: { domain: true },
	});
	const taken = new Set(rows.flatMap((r) => parseSsoDomains(r.domain)));
	const clash = domains.find((d) => taken.has(d));
	if (clash) {
		throw new TRPCError({
			code: "CONFLICT",
			message: `${clash} is already used by another SSO provider`,
		});
	}
};

export const deleteSsoProvider = async (
	organizationId: string,
	providerId: string,
) => {
	await findOrganizationSsoProvider(organizationId, providerId);
	await db.transaction(async (tx) => {
		await tx.delete(account).where(eq(account.providerId, providerId));
		await tx
			.delete(ssoProvider)
			.where(
				and(
					eq(ssoProvider.organizationId, organizationId),
					eq(ssoProvider.providerId, providerId),
				),
			);
	});
};

export const markSsoProviderVerified = async (
	organizationId: string,
	providerId: string,
) => {
	await findOrganizationSsoProvider(organizationId, providerId);
	await db
		.update(ssoProvider)
		.set({ domainVerified: true })
		.where(eq(ssoProvider.providerId, providerId));
};

export const hasVerifiedSsoProvider = async () =>
	!!(await db.query.ssoProvider.findFirst({
		where: eq(ssoProvider.domainVerified, true),
		columns: { id: true },
	}));

/** Whether an SSO-created user's email belongs to the domains its provider verified. */
export const isEmailAllowedForSsoProvider = async (
	email: string,
	providerId: string,
) => {
	const row = await db.query.ssoProvider.findFirst({
		where: eq(ssoProvider.providerId, providerId),
		columns: { domain: true, domainVerified: true },
	});
	if (!row?.domainVerified) return false;
	const emailDomain = email.split("@")[1]?.trim().toLowerCase();
	if (!emailDomain) return false;
	return parseSsoDomains(row.domain).some(
		(d) => emailDomain === d || emailDomain.endsWith(`.${d}`),
	);
};
