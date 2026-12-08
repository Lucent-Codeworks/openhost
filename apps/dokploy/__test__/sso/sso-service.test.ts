import { beforeEach, describe, expect, it, vi } from "vitest";

const mockDb = vi.hoisted(() => ({
	query: {
		ssoProvider: { findMany: vi.fn(), findFirst: vi.fn() },
	},
}));
vi.mock("@dokploy/server/db", () => ({ db: mockDb }));

const {
	assertSsoDomainsAvailable,
	getSsoTrustedOrigins,
	isEmailAllowedForSsoProvider,
	requestToHeaders,
	withSsoRegistrationOrigins,
} = await import("@dokploy/server/services/sso");

beforeEach(() => {
	vi.clearAllMocks();
});

describe("isEmailAllowedForSsoProvider", () => {
	const provider = (domain: string, domainVerified: boolean) =>
		mockDb.query.ssoProvider.findFirst.mockResolvedValue({
			domain,
			domainVerified,
		});

	it("allows an email on a verified domain", async () => {
		provider("example.com,example.org", true);
		await expect(
			isEmailAllowedForSsoProvider("Ana@Example.org", "okta"),
		).resolves.toBe(true);
	});

	it("allows subdomains of a verified domain", async () => {
		provider("example.com", true);
		await expect(
			isEmailAllowedForSsoProvider("ana@eu.example.com", "okta"),
		).resolves.toBe(true);
	});

	it("rejects an email on another domain", async () => {
		provider("example.com", true);
		await expect(
			isEmailAllowedForSsoProvider("owner@victim.com", "okta"),
		).resolves.toBe(false);
	});

	it("rejects a lookalike domain", async () => {
		provider("example.com", true);
		await expect(
			isEmailAllowedForSsoProvider("ana@evilexample.com", "okta"),
		).resolves.toBe(false);
	});

	it("rejects every email while the domain is unverified", async () => {
		provider("example.com", false);
		await expect(
			isEmailAllowedForSsoProvider("ana@example.com", "okta"),
		).resolves.toBe(false);
	});

	it("rejects an unknown provider", async () => {
		mockDb.query.ssoProvider.findFirst.mockResolvedValue(undefined);
		await expect(
			isEmailAllowedForSsoProvider("ana@example.com", "missing"),
		).resolves.toBe(false);
	});
});

describe("getSsoTrustedOrigins", () => {
	it("trusts the origins stored in OIDC and SAML providers", async () => {
		mockDb.query.ssoProvider.findMany.mockResolvedValue([
			{
				issuer: "https://idp.example.com/realms/main",
				oidcConfig: JSON.stringify({
					discoveryEndpoint:
						"https://idp.example.com/realms/main/.well-known/openid-configuration",
					tokenEndpoint: "https://tokens.example.net/token",
				}),
				samlConfig: null,
			},
			{
				issuer: "https://saml.example.org/entity",
				oidcConfig: null,
				samlConfig: JSON.stringify({
					entryPoint: "https://sso.example.org/login",
				}),
			},
		]);
		const origins = await getSsoTrustedOrigins();
		expect(origins.sort()).toEqual(
			[
				"https://idp.example.com",
				"https://tokens.example.net",
				"https://saml.example.org",
				"https://sso.example.org",
			].sort(),
		);
	});

	it("trusts origins of a provider being registered only during that call", async () => {
		mockDb.query.ssoProvider.findMany.mockResolvedValue([]);
		const during = await withSsoRegistrationOrigins(
			["https://new-idp.example.com"],
			() => getSsoTrustedOrigins(),
		);
		expect(during).toEqual(["https://new-idp.example.com"]);
		await expect(getSsoTrustedOrigins()).resolves.toEqual([]);
	});

	it("ignores stored values that are not URLs", async () => {
		mockDb.query.ssoProvider.findMany.mockResolvedValue([
			{ issuer: "not a url", oidcConfig: "{broken", samlConfig: null },
		]);
		await expect(getSsoTrustedOrigins()).resolves.toEqual([]);
	});
});

describe("assertSsoDomainsAvailable", () => {
	it("rejects a domain another provider already uses", async () => {
		mockDb.query.ssoProvider.findMany.mockResolvedValue([
			{ domain: "example.com, example.org" },
		]);
		await expect(
			assertSsoDomainsAvailable(["example.org"]),
		).rejects.toMatchObject({ code: "CONFLICT" });
	});

	it("accepts unused domains", async () => {
		mockDb.query.ssoProvider.findMany.mockResolvedValue([
			{ domain: "example.com" },
		]);
		await expect(
			assertSsoDomainsAvailable(["example.net"]),
		).resolves.toBeUndefined();
	});
});

describe("requestToHeaders", () => {
	it("copies single and repeated headers", () => {
		const headers = requestToHeaders({
			headers: {
				cookie: "session=abc",
				"x-forwarded-for": ["1.1.1.1", "2.2.2.2"],
				missing: undefined,
			},
		});
		expect(headers.get("cookie")).toBe("session=abc");
		expect(headers.get("x-forwarded-for")).toBe("1.1.1.1, 2.2.2.2");
		expect(headers.has("missing")).toBe(false);
	});
});
