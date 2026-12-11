import { generateOpenApiDocument } from "@dokploy/trpc-openapi";
import { describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";

// The REST handler builds this document on the first /api request; if any
// procedure can't be mapped, every REST call fails with a 500. GET procedures
// with array, object or transformed inputs need `openapi: { enabled: false }`.
describe("OpenAPI document", () => {
	it("generates for every procedure on the router", () => {
		expect(() =>
			generateOpenApiDocument(appRouter, {
				title: "openhost API",
				version: "test",
				baseUrl: "http://localhost/api",
			}),
		).not.toThrow();
	});
});
