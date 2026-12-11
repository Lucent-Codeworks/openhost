import {
	applyMongoChanges,
	DatabaseEditorError,
	findMongoById,
	getMongoCatalog,
	getMongoDocuments,
	type MongoTarget,
	runMongoScript,
	sampleMongoFields,
} from "@dokploy/server";
import {
	checkServiceAccess,
	checkServicePermissionAndAccess,
} from "@dokploy/server/services/permission";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

const name = z.string().min(1).max(255);

const target = z.object({
	mongoId: z.string().min(1),
	/** The database `db` starts on in scripts. */
	database: name.optional(),
});

const CELL_TYPES = [
	"string",
	"int",
	"long",
	"double",
	"decimal",
	"bool",
	"date",
	"objectId",
	"null",
	"object",
	"array",
	"other",
] as const;

const cell = z.object({
	t: z.enum(CELL_TYPES),
	v: z.string().max(16_000_000).nullable(),
	c: z.string().max(16_000_000).optional(),
});

const cells = z.record(z.string().min(1).max(1024), cell);

const change = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("insert"), set: cells }),
	z.object({
		kind: z.literal("delete"),
		id: z.string().min(1),
		label: z.string().max(200),
	}),
	z.object({
		kind: z.literal("update"),
		id: z.string().min(1),
		label: z.string().max(200),
		set: cells,
		unset: z.array(z.string().min(1).max(1024)).max(10_000),
		expect: z.record(z.string().min(1).max(1024), cell.nullable()),
	}),
]);

const resolve = async (mongoId: string, database?: string) => {
	const service = await findMongoById(mongoId);
	return {
		appName: service.appName,
		serverId: service.serverId,
		user: service.databaseUser,
		password: service.databasePassword,
		database: database ?? "test",
	} satisfies MongoTarget;
};

const toTrpcError = (error: unknown): never => {
	if (error instanceof DatabaseEditorError) {
		throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
	}
	if (error instanceof TRPCError) throw error;
	throw new TRPCError({
		code: "INTERNAL_SERVER_ERROR",
		message: "Couldn't reach the database.",
		cause: error,
	});
};

/** Document browsing and editing for MongoDB services. */
export const mongoEditorRouter = createTRPCRouter({
	catalog: protectedProcedure.input(target).query(async ({ input, ctx }) => {
		await checkServiceAccess(ctx, input.mongoId, "read");
		const t = await resolve(input.mongoId, input.database);
		return getMongoCatalog(t).catch(toTrpcError);
	}),
	documents: protectedProcedure
		// REST GET inputs must be scalar query params; the `sort` object would make
		// building the OpenAPI handler throw and take down every /api route.
		.meta({
			openapi: {
				path: "/mongoEditor.documents",
				method: "GET",
				override: true,
				enabled: false,
			},
		})
		.input(
			target.extend({
				collectionDatabase: name,
				collection: name,
				filter: z.string().max(100_000).default(""),
				sort: z
					.array(
						z.object({
							field: z.string().min(1).max(1024),
							direction: z.enum(["asc", "desc"]),
						}),
					)
					.max(10)
					.default([]),
				limit: z.number().int().min(1).max(1000).default(50),
				offset: z.number().int().min(0).default(0),
			}),
		)
		.query(async ({ input, ctx }) => {
			await checkServiceAccess(ctx, input.mongoId, "read");
			const t = await resolve(input.mongoId, input.database);
			return getMongoDocuments(t, {
				database: input.collectionDatabase,
				collection: input.collection,
				filter: input.filter,
				sort: input.sort,
				limit: input.limit,
				offset: input.offset,
			}).catch(toTrpcError);
		}),
	fields: protectedProcedure
		.input(
			target.extend({
				collectionDatabase: name,
				collection: name,
				size: z.number().int().min(1).max(5000).default(500),
			}),
		)
		.query(async ({ input, ctx }) => {
			await checkServiceAccess(ctx, input.mongoId, "read");
			const t = await resolve(input.mongoId, input.database);
			return sampleMongoFields(
				t,
				input.collectionDatabase,
				input.collection,
				input.size,
			).catch(toTrpcError);
		}),
	applyChanges: protectedProcedure
		.input(
			target.extend({
				collectionDatabase: name,
				collection: name,
				changes: z.array(change).min(1).max(10_000),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			await checkServicePermissionAndAccess(ctx, input.mongoId, {
				service: ["create"],
			});
			const t = await resolve(input.mongoId, input.database);
			return applyMongoChanges(
				t,
				input.collectionDatabase,
				input.collection,
				input.changes,
			).catch(toTrpcError);
		}),
	run: protectedProcedure
		.input(
			target.extend({
				// The script travels as a command-line argument, which Linux caps
				// at 128 KiB per argument.
				script: z
					.string()
					.min(1)
					.refine((s) => Buffer.byteLength(s) <= 120_000, {
						message: "Scripts can be at most 120 KB",
					}),
				maxRows: z.number().int().min(1).max(10_000).default(1000),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			await checkServicePermissionAndAccess(ctx, input.mongoId, {
				service: ["create"],
			});
			const t = await resolve(input.mongoId, input.database);
			return runMongoScript(t, input.script, {
				maxRows: input.maxRows,
			}).catch(toTrpcError);
		}),
});
