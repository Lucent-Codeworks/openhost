import { db } from "@dokploy/server/db";
import {
	applications,
	domains,
	forwardAuthSettings,
	previewDeployments,
	ssoProvider,
} from "@dokploy/server/db/schema";
import {
	deriveBaseDomain,
	deriveCookieSecret,
	forwardAuthCallbackUrl,
	isForwardAuthRunning,
	removeForwardAuth,
	setupForwardAuth,
} from "@dokploy/server/setup/forward-auth-setup";
import { manageDomain } from "@dokploy/server/utils/traefik/domain";
import {
	manageForwardAuthDomain,
	removeForwardAuthDomain,
	removeForwardAuthMiddleware,
} from "@dokploy/server/utils/traefik/forward-auth";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { findApplicationById } from "./application";
import { type Domain, findDomainById, updateDomainById } from "./domain";
import { findPreviewDeploymentById } from "./preview-deployment";

type ServerId = string | null;

const serverFilter = (serverId: ServerId) =>
	serverId
		? eq(forwardAuthSettings.serverId, serverId)
		: isNull(forwardAuthSettings.serverId);

export const findForwardAuthGate = (serverId: ServerId) =>
	db.query.forwardAuthSettings.findFirst({ where: serverFilter(serverId) });

export const getForwardAuthSettings = findForwardAuthGate;

const hostMatchesBaseDomain = (host: string, baseDomain: string) => {
	const base = baseDomain.replace(/^\./, "").toLowerCase();
	const normalized = host.trim().toLowerCase();
	return normalized === base || normalized.endsWith(`.${base}`);
};

const baseDomainLabel = (baseDomain: string) => baseDomain.replace(/^\./, "");

/**
 * oauth2-proxy's session cookie is scoped to the auth domain's base domain and
 * is secure-only when the auth domain uses HTTPS. A protected host outside that
 * domain, or on plain HTTP behind an HTTPS gate, would loop back to sign-in.
 */
const assertHostMatchesGate = (
	gate: { baseDomain: string; https: boolean },
	host: string,
	https: boolean,
) => {
	if (!hostMatchesBaseDomain(host, gate.baseDomain)) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: `${host} must be under ${baseDomainLabel(gate.baseDomain)}, the auth domain's base domain`,
		});
	}
	if (gate.https && !https) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message:
				"The auth domain uses HTTPS, so protected domains must use HTTPS too",
		});
	}
};

export const assertPreviewMatchesAuthSettings = (
	gate: { baseDomain: string; https: boolean },
	preview: { previewWildcard: string | null; previewHttps: boolean },
) => {
	const wildcard = preview.previewWildcard?.trim();
	if (!wildcard) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: `Previews use *.sslip.io by default, which is not under ${baseDomainLabel(gate.baseDomain)}. Set a preview wildcard domain under it first.`,
		});
	}
	if (!wildcard.startsWith("*.")) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "The preview wildcard domain must start with *.",
		});
	}
	assertHostMatchesGate(gate, wildcard.slice(2), preview.previewHttps);
};

/** Application domains on a server that use its auth gate, previews included. */
const findProtectedDomains = async (serverId: ServerId) => {
	const appFilter = serverId
		? eq(applications.serverId, serverId)
		: isNull(applications.serverId);
	const direct = await db
		.select({ domainId: domains.domainId })
		.from(domains)
		.innerJoin(
			applications,
			eq(domains.applicationId, applications.applicationId),
		)
		.where(and(eq(domains.forwardAuthEnabled, true), appFilter));
	const previews = await db
		.select({ domainId: domains.domainId })
		.from(domains)
		.innerJoin(
			previewDeployments,
			eq(domains.previewDeploymentId, previewDeployments.previewDeploymentId),
		)
		.innerJoin(
			applications,
			eq(previewDeployments.applicationId, applications.applicationId),
		)
		.where(and(eq(domains.forwardAuthEnabled, true), appFilter));
	return [...direct, ...previews].map((d) => d.domainId);
};

const resolveDomainApplication = async (domain: Domain) => {
	if (domain.applicationId) {
		return findApplicationById(domain.applicationId);
	}
	if (domain.previewDeploymentId) {
		const preview = await findPreviewDeploymentById(domain.previewDeploymentId);
		const application = await findApplicationById(preview.applicationId);
		application.appName = preview.appName;
		return application;
	}
	throw new TRPCError({
		code: "BAD_REQUEST",
		message: "SSO protection is only available for application domains",
	});
};

const rerenderDomain = async (domainId: string) => {
	const domain = await findDomainById(domainId);
	const application = await resolveDomainApplication(domain);
	await manageDomain(application, domain);
	if (!domain.forwardAuthEnabled) {
		await removeForwardAuthMiddleware(application, domain.uniqueConfigKey);
	}
};

const parseOidc = (value: string | null) => {
	if (!value) return null;
	try {
		return JSON.parse(value) as {
			clientId?: string;
			clientSecret?: string;
			issuer?: string;
			scopes?: string[];
		};
	} catch {
		return null;
	}
};

export const getForwardAuthGateStatus = async (serverId: ServerId) => {
	const gate = await findForwardAuthGate(serverId);
	if (!gate) return null;
	const [running, protectedDomains] = await Promise.all([
		isForwardAuthRunning(serverId ?? undefined).catch(() => false),
		findProtectedDomains(serverId),
	]);
	return {
		providerId: gate.providerId,
		authDomain: gate.authDomain,
		baseDomain: gate.baseDomain,
		https: gate.https,
		certificateType: gate.certificateType,
		customCertResolver: gate.customCertResolver,
		callbackUrl: forwardAuthCallbackUrl(gate.authDomain, gate.https),
		running,
		protectedDomains: protectedDomains.length,
	};
};

export interface ForwardAuthGateInput {
	serverId: ServerId;
	organizationId: string;
	providerId: string;
	authDomain: string;
	https: boolean;
	certificateType: "none" | "letsencrypt" | "custom";
	customCertResolver?: string;
}

/** Deploys or updates the server's oauth2-proxy and its auth domain, then refreshes the domains it protects. */
export const configureForwardAuthGate = async (input: ForwardAuthGateInput) => {
	const provider = await db.query.ssoProvider.findFirst({
		where: and(
			eq(ssoProvider.providerId, input.providerId),
			eq(ssoProvider.organizationId, input.organizationId),
		),
	});
	const oidc = parseOidc(provider?.oidcConfig ?? null);
	if (!provider || !oidc?.clientId || !oidc.clientSecret) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Choose an OpenID Connect provider from this organization",
		});
	}

	const authDomain = input.authDomain.trim().toLowerCase();
	const baseDomain = deriveBaseDomain(authDomain);
	const certificateType = input.https ? input.certificateType : "none";
	const customCertResolver =
		certificateType === "custom" ? input.customCertResolver : undefined;

	await setupForwardAuth({
		serverId: input.serverId ?? undefined,
		oidc: {
			clientId: oidc.clientId,
			clientSecret: oidc.clientSecret,
			issuer: oidc.issuer ?? provider.issuer,
			scopes: oidc.scopes,
		},
		cookieSecret: deriveCookieSecret(input.serverId ?? "dokploy-server"),
		authDomain,
		baseDomain,
		authDomainHttps: input.https,
	});
	await manageForwardAuthDomain(input.serverId, {
		authDomain,
		https: input.https,
		certificateType,
		customCertResolver,
	});

	const values = {
		providerId: provider.providerId,
		authDomain,
		baseDomain,
		https: input.https,
		certificateType,
		customCertResolver: customCertResolver ?? null,
	};
	const existing = await findForwardAuthGate(input.serverId);
	if (existing) {
		await db
			.update(forwardAuthSettings)
			.set(values)
			.where(
				eq(
					forwardAuthSettings.forwardAuthSettingsId,
					existing.forwardAuthSettingsId,
				),
			);
	} else {
		await db
			.insert(forwardAuthSettings)
			.values({ ...values, serverId: input.serverId });
	}

	// Protected domains point at the auth domain, which may have changed.
	for (const domainId of await findProtectedDomains(input.serverId)) {
		await rerenderDomain(domainId);
	}
};

export const removeForwardAuthGate = async (serverId: ServerId) => {
	const gate = await findForwardAuthGate(serverId);
	if (!gate) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Application authentication is not set up on this server",
		});
	}
	const protectedDomains = await findProtectedDomains(serverId);
	if (protectedDomains.length > 0) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: `${protectedDomains.length} domain(s) are still protected. Turn off SSO on them first.`,
		});
	}
	await removeForwardAuth(serverId ?? undefined);
	await removeForwardAuthDomain(serverId);
	await db
		.delete(forwardAuthSettings)
		.where(
			eq(forwardAuthSettings.forwardAuthSettingsId, gate.forwardAuthSettingsId),
		);
};

export const getDomainForwardAuthStatus = async (domainId: string) => {
	const domain = await findDomainById(domainId);
	const application = await resolveDomainApplication(domain);
	const gate = await findForwardAuthGate(application.serverId ?? null);
	return {
		enabled: domain.forwardAuthEnabled,
		gateConfigured: !!gate,
		authDomain: gate?.authDomain ?? null,
		sharesBaseDomain: gate
			? hostMatchesBaseDomain(domain.host, gate.baseDomain)
			: false,
	};
};

export const setDomainForwardAuth = async (
	domainId: string,
	enabled: boolean,
) => {
	const domain = await findDomainById(domainId);
	const application = await resolveDomainApplication(domain);
	if (enabled) {
		const gate = await findForwardAuthGate(application.serverId ?? null);
		if (!gate) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message:
					"Set up application authentication for this server first, under Settings → SSO",
			});
		}
		assertHostMatchesGate(gate, domain.host, domain.https);
	}
	await updateDomainById(domainId, { forwardAuthEnabled: enabled });
	await rerenderDomain(domainId);
	return domain;
};

const normalizeList = (values: string[] | null) => {
	const list = [
		...new Set((values ?? []).map((v) => v.trim()).filter(Boolean)),
	];
	return list.length > 0 ? list : null;
};

/** Updates who may pass the gate and re-renders every protected domain of the application and its previews. */
export const setApplicationSsoAllowlist = async (
	applicationId: string,
	allowlist: {
		emails: string[] | null;
		groups: string[] | null;
		emailDomains: string[] | null;
	},
) => {
	await db
		.update(applications)
		.set({
			ssoAllowedEmails: normalizeList(allowlist.emails),
			ssoAllowedGroups: normalizeList(allowlist.groups),
			ssoAllowedEmailDomains: normalizeList(allowlist.emailDomains),
		})
		.where(eq(applications.applicationId, applicationId));

	const previews = await db.query.previewDeployments.findMany({
		where: eq(previewDeployments.applicationId, applicationId),
		columns: { previewDeploymentId: true },
	});
	const previewIds = previews.map((p) => p.previewDeploymentId);
	const protectedDomains = await db.query.domains.findMany({
		where: and(
			eq(domains.forwardAuthEnabled, true),
			previewIds.length > 0
				? or(
						eq(domains.applicationId, applicationId),
						inArray(domains.previewDeploymentId, previewIds),
					)
				: eq(domains.applicationId, applicationId),
		),
		columns: { domainId: true },
	});
	for (const { domainId } of protectedDomains) {
		await rerenderDomain(domainId);
	}
};

/** Sets SSO for future previews and applies it to the ones already running. */
export const setPreviewForwardAuth = async (
	applicationId: string,
	enabled: boolean,
) => {
	const application = await findApplicationById(applicationId);
	if (enabled) {
		const gate = await findForwardAuthGate(application.serverId ?? null);
		if (!gate) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message:
					"Set up application authentication for this server first, under Settings → SSO",
			});
		}
		assertPreviewMatchesAuthSettings(gate, application);
	}
	await db
		.update(applications)
		.set({ previewForwardAuthEnabled: enabled })
		.where(eq(applications.applicationId, applicationId));

	const previews = await db.query.previewDeployments.findMany({
		where: eq(previewDeployments.applicationId, applicationId),
		columns: { domainId: true },
	});
	for (const { domainId } of previews) {
		if (!domainId) continue;
		await updateDomainById(domainId, { forwardAuthEnabled: enabled });
		await rerenderDomain(domainId);
	}
};
