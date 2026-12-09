import { beforeEach, describe, expect, it, vi } from "vitest";

const mockDb = vi.hoisted(() => ({
	query: {
		ssoProvider: { findMany: vi.fn() },
		scimProvider: { findFirst: vi.fn() },
	},
}));
vi.mock("@dokploy/server/db", () => ({ db: mockDb }));

const { assertScimProviderIdAvailable, isEmailAllowedForScim } = await import(
	"@dokploy/server/services/scim"
);

beforeEach(() => {
	vi.clearAllMocks();
});

describe("isEmailAllowedForScim", () => {
	it("allows emails on the organization's verified SSO domains", async () => {
		mockDb.query.ssoProvider.findMany.mockResolvedValue([
			{ domain: "example.com,example.org" },
		]);
		await expect(
			isEmailAllowedForScim("org-a", "ana@example.org"),
		).resolves.toBe(true);
	});

	it("rejects emails on other domains", async () => {
		mockDb.query.ssoProvider.findMany.mockResolvedValue([
			{ domain: "example.com" },
		]);
		await expect(
			isEmailAllowedForScim("org-a", "ana@victim.com"),
		).resolves.toBe(false);
	});

	it("rejects everything when the organization has no verified SSO domain", async () => {
		mockDb.query.ssoProvider.findMany.mockResolvedValue([]);
		await expect(
			isEmailAllowedForScim("org-a", "ana@example.com"),
		).resolves.toBe(false);
	});

	it("rejects tokens that are not tied to an organization", async () => {
		await expect(isEmailAllowedForScim(null, "ana@example.com")).resolves.toBe(
			false,
		);
		expect(mockDb.query.ssoProvider.findMany).not.toHaveBeenCalled();
	});
});

describe("assertScimProviderIdAvailable", () => {
	it("rejects a name another organization uses", async () => {
		mockDb.query.scimProvider.findFirst.mockResolvedValue({
			organizationId: "org-b",
		});
		await expect(
			assertScimProviderIdAvailable("org-a", "okta"),
		).rejects.toMatchObject({ code: "CONFLICT" });
	});

	it("allows reusing the organization's own name to replace its token", async () => {
		mockDb.query.scimProvider.findFirst.mockResolvedValue({
			organizationId: "org-a",
		});
		await expect(
			assertScimProviderIdAvailable("org-a", "okta"),
		).resolves.toBeUndefined();
	});
});
