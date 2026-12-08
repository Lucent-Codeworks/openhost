import {
	assertSsoDomainsAvailable,
	auth,
	deleteSsoProvider,
	discoverOidcOrigins,
	findOrganizationSsoProvider,
	getWebServerSettings,
	hasVerifiedSsoProvider,
	IS_CLOUD,
	isInstanceOwner,
	listSsoProviders,
	markSsoProviderVerified,
	requestToHeaders,
	withSsoRegistrationOrigins,
} from "@dokploy/server";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
	createTRPCRouter,
	protectedProcedure,
	publicProcedure,
	requireSensitiveVerification,
} from "@/server/api/trpc";
import { audit } from "@/server/api/utils/audit";

// Kept local: some tests mock @dokploy/server entirely, so nothing from it may be read at import time.
const PROVIDER_ID_REGEX = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;
const DOMAIN_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

const domainsInput = z
	.array(z.string())
	.transform((list) => [
		...new Set(list.map((d) => d.trim().toLowerCase()).filter(Boolean)),
	])
	.refine((list) => list.length > 0 && list.length <= 20, {
		message: "Add between 1 and 20 email domains",
	})
	.refine((list) => list.every((d) => DOMAIN_REGEX.test(d)), {
		message: "Enter domains like example.com",
	});

const oidcInput = z.object({
	type: z.literal("oidc"),
	issuer: z.url(),
	discoveryEndpoint: z.url().optional(),
	clientId: z.string().min(1),
	// Empty on update keeps the stored secret.
	clientSecret: z.string(),
	scopes: z.array(z.string().min(1)).optional(),
	pkce: z.boolean().default(true),
});

const samlInput = z.object({
	type: z.literal("saml"),
	issuer: z.url(),
	entryPoint: z.url().optional(),
	cert: z.string().optional(),
	idpMetadata: z.string().max(100_000).optional(),
	audience: z.string().optional(),
	identifierFormat: z.string().optional(),
});

const providerInput = z.object({
	providerId: z
		.string()
		.regex(PROVIDER_ID_REGEX, "Use 3-50 lowercase letters, numbers and dashes"),
	domains: domainsInput,
	config: z.discriminatedUnion("type", [oidcInput, samlInput]),
});

const ssoManagerProcedure = protectedProcedure
	.use(async ({ ctx, next }) => {
		if (ctx.user.role !== "owner" && ctx.user.role !== "admin") {
			throw new TRPCError({
				code: "FORBIDDEN",
				message: "Only owners and admins can manage SSO",
			});
		}
		return next();
	})
	.use(requireSensitiveVerification);

type RequestLike = {
	headers: Record<string, string | string[] | undefined>;
};

const firstHeader = (req: RequestLike, name: string) => {
	const value = req.headers[name];
	return (Array.isArray(value) ? value[0] : value)?.split(",")[0]?.trim();
};

const authBaseUrl = (req: RequestLike) => {
	const host = firstHeader(req, "x-forwarded-host") ?? firstHeader(req, "host");
	const proto = firstHeader(req, "x-forwarded-proto") ?? "http";
	return `${proto}://${host}/api/auth`;
};

const toTRPCError = (error: unknown) => {
	if (error instanceof TRPCError) return error;
	const status = (error as { statusCode?: number })?.statusCode;
	const message =
		(error as { body?: { message?: string } })?.body?.message ??
		(error instanceof Error ? error.message : "SSO request failed");
	return new TRPCError({
		code:
			status === 403
				? "FORBIDDEN"
				: status === 404
					? "NOT_FOUND"
					: status === 409
						? "CONFLICT"
						: "BAD_REQUEST",
		message,
	});
};

const callAuth = async <T>(fn: () => Promise<T>) => {
	try {
		return await fn();
	} catch (error) {
		throw toTRPCError(error);
	}
};

const buildConfig = async (
	input: z.infer<typeof providerInput>,
	baseUrl: string,
	isUpdate: boolean,
) => {
	const { config } = input;
	if (config.type === "oidc") {
		if (!isUpdate && !config.clientSecret) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "The client secret is required",
			});
		}
		const discoveryEndpoint =
			config.discoveryEndpoint ??
			`${config.issuer.replace(/\/$/, "")}/.well-known/openid-configuration`;
		return {
			origins: await discoverOidcOrigins(discoveryEndpoint),
			body: {
				oidcConfig: {
					clientId: config.clientId,
					clientSecret: config.clientSecret,
					discoveryEndpoint,
					scopes: config.scopes?.length
						? config.scopes
						: ["openid", "email", "profile"],
					pkce: config.pkce,
				},
			},
		};
	}
	if (!isUpdate && !config.idpMetadata && !(config.entryPoint && config.cert)) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message:
				"Provide the IdP metadata XML, or both the SSO URL and the signing certificate",
		});
	}
	return {
		origins: [config.issuer, config.entryPoint]
			.filter((u): u is string => !!u)
			.map((u) => new URL(u).origin),
		body: {
			samlConfig: {
				entryPoint: config.entryPoint ?? "",
				cert: config.cert ?? "",
				callbackUrl: `${baseUrl}/sso/saml2/sp/acs/${input.providerId}`,
				audience: config.audience || undefined,
				identifierFormat: config.identifierFormat || undefined,
				idpMetadata: config.idpMetadata
					? { metadata: config.idpMetadata }
					: undefined,
				spMetadata: {},
			},
		},
	};
};

export const ssoRouter = createTRPCRouter({
	showSignInWithSSO: publicProcedure.query(() => hasVerifiedSsoProvider()),

	enforceSSO: publicProcedure.query(async () => {
		if (IS_CLOUD) return false;
		const settings = await getWebServerSettings();
		return !!settings?.enforceSSO;
	}),

	listProviders: protectedProcedure.query(async ({ ctx }) => {
		if (ctx.user.role !== "owner" && ctx.user.role !== "admin") {
			throw new TRPCError({ code: "FORBIDDEN" });
		}
		return {
			providers: await listSsoProviders(ctx.session.activeOrganizationId),
			canMarkVerified: await isInstanceOwner(ctx.user.id),
		};
	}),

	register: ssoManagerProcedure
		.input(providerInput)
		.mutation(async ({ ctx, input }) => {
			await assertSsoDomainsAvailable(input.domains);
			const { origins, body } = await buildConfig(
				input,
				authBaseUrl(ctx.req),
				false,
			);
			await withSsoRegistrationOrigins(origins, () =>
				callAuth(() =>
					auth.registerSSOProvider({
						body: {
							providerId: input.providerId,
							issuer: input.config.issuer,
							domain: input.domains.join(","),
							organizationId: ctx.session.activeOrganizationId,
							...body,
						},
						headers: requestToHeaders(ctx.req),
					}),
				),
			);
			await audit(ctx, {
				action: "create",
				resourceType: "ssoProvider",
				resourceId: input.providerId,
				resourceName: input.providerId,
				metadata: { type: input.config.type, domains: input.domains },
			});
			return true;
		}),

	update: ssoManagerProcedure
		.input(providerInput)
		.mutation(async ({ ctx, input }) => {
			const existing = await findOrganizationSsoProvider(
				ctx.session.activeOrganizationId,
				input.providerId,
			);
			const existingType = existing.oidcConfig ? "oidc" : "saml";
			if (existingType !== input.config.type) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "The provider type cannot be changed",
				});
			}
			await assertSsoDomainsAvailable(input.domains, input.providerId);
			const { origins, body } = await buildConfig(
				input,
				authBaseUrl(ctx.req),
				true,
			);
			await withSsoRegistrationOrigins(origins, () =>
				callAuth(() =>
					auth.updateSSOProvider({
						body: {
							providerId: input.providerId,
							issuer: input.config.issuer,
							domain: input.domains.join(","),
							...body,
							oidcConfig: body.oidcConfig && {
								...body.oidcConfig,
								clientSecret: body.oidcConfig.clientSecret || undefined,
							},
							samlConfig: body.samlConfig && {
								...body.samlConfig,
								entryPoint: body.samlConfig.entryPoint || undefined,
								cert: body.samlConfig.cert || undefined,
							},
						},
						headers: requestToHeaders(ctx.req),
					}),
				),
			);
			await audit(ctx, {
				action: "update",
				resourceType: "ssoProvider",
				resourceId: input.providerId,
				resourceName: input.providerId,
				metadata: { domains: input.domains },
			});
			return true;
		}),

	deleteProvider: ssoManagerProcedure
		.input(z.object({ providerId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			await deleteSsoProvider(
				ctx.session.activeOrganizationId,
				input.providerId,
			);
			await audit(ctx, {
				action: "delete",
				resourceType: "ssoProvider",
				resourceId: input.providerId,
				resourceName: input.providerId,
			});
			return true;
		}),

	requestDomainVerification: ssoManagerProcedure
		.input(z.object({ providerId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			await findOrganizationSsoProvider(
				ctx.session.activeOrganizationId,
				input.providerId,
			);
			const result = await callAuth(() =>
				auth.requestDomainVerification({
					body: { providerId: input.providerId },
					headers: requestToHeaders(ctx.req),
				}),
			);
			return {
				recordName: `_better-auth-token-${input.providerId}`,
				recordValue: result.domainVerificationToken,
			};
		}),

	verifyDomain: ssoManagerProcedure
		.input(z.object({ providerId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			await findOrganizationSsoProvider(
				ctx.session.activeOrganizationId,
				input.providerId,
			);
			await callAuth(() =>
				auth.verifyDomain({
					body: { providerId: input.providerId },
					headers: requestToHeaders(ctx.req),
				}),
			);
			await audit(ctx, {
				action: "update",
				resourceType: "ssoProvider",
				resourceId: input.providerId,
				resourceName: input.providerId,
				metadata: { domainVerified: true, method: "dns" },
			});
			return true;
		}),

	// For domains that public DNS cannot reach, such as internal ones.
	markVerified: ssoManagerProcedure
		.input(z.object({ providerId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			if (!(await isInstanceOwner(ctx.user.id))) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only the instance owner can mark a domain as verified",
				});
			}
			await markSsoProviderVerified(
				ctx.session.activeOrganizationId,
				input.providerId,
			);
			await audit(ctx, {
				action: "update",
				resourceType: "ssoProvider",
				resourceId: input.providerId,
				resourceName: input.providerId,
				metadata: { domainVerified: true, method: "manual" },
			});
			return true;
		}),
});
