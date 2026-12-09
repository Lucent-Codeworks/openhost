import {
	findPostgresById,
	getPostgresCatalog,
	getPostgresRows,
	listPostgresDatabases,
	PG_FILTER_OPERATORS,
	PostgresEditorError,
	type PostgresTarget,
	runPostgresScript,
} from "@dokploy/server";
import {
	checkServiceAccess,
	checkServicePermissionAndAccess,
} from "@dokploy/server/services/permission";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

// psql reads a database name containing "=" or a URI scheme as a connection
// string, which could point the session at another host.
const databaseName = z
	.string()
	.min(1)
	.max(63)
	.refine((name) => !name.includes("=") && !/^postgres(ql)?:/i.test(name), {
		message: "Invalid database name",
	});

const target = z.object({
	postgresId: z.string().min(1),
	database: databaseName.optional(),
});

const resolveTarget = async (
	postgresId: string,
	database?: string,
): Promise<PostgresTarget> => {
	const postgres = await findPostgresById(postgresId);
	return {
		appName: postgres.appName,
		serverId: postgres.serverId,
		user: postgres.databaseUser,
		database: database ?? postgres.databaseName,
	};
};

const toTrpcError = (error: unknown): never => {
	if (error instanceof PostgresEditorError) {
		throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
	}
	if (error instanceof TRPCError) throw error;
	throw new TRPCError({
		code: "INTERNAL_SERVER_ERROR",
		message: "Couldn't reach the database.",
		cause: error,
	});
};

export const postgresEditorRouter = createTRPCRouter({
	databases: protectedProcedure.input(target).query(async ({ input, ctx }) => {
		await checkServiceAccess(ctx, input.postgresId, "read");
		const t = await resolveTarget(input.postgresId, input.database);
		return {
			default: t.database,
			databases: await listPostgresDatabases(t).catch(toTrpcError),
		};
	}),
	catalog: protectedProcedure.input(target).query(async ({ input, ctx }) => {
		await checkServiceAccess(ctx, input.postgresId, "read");
		const t = await resolveTarget(input.postgresId, input.database);
		return getPostgresCatalog(t).catch(toTrpcError);
	}),
	rows: protectedProcedure
		.input(
			target.extend({
				schema: z.string().min(1),
				table: z.string().min(1),
				columns: z.array(z.string().min(1)).max(1600),
				withCtid: z.boolean().default(false),
				filters: z
					.array(
						z.object({
							column: z.string().min(1),
							operator: z.enum(PG_FILTER_OPERATORS),
							value: z.string().max(10_000).optional(),
						}),
					)
					.max(50)
					.default([]),
				match: z.enum(["all", "any"]).default("all"),
				sort: z
					.array(
						z.object({
							column: z.string().min(1),
							direction: z.enum(["asc", "desc"]),
						}),
					)
					.max(10)
					.default([]),
				limit: z.number().int().min(1).max(1000).default(100),
				offset: z.number().int().min(0).default(0),
			}),
		)
		.query(async ({ input, ctx }) => {
			await checkServiceAccess(ctx, input.postgresId, "read");
			const t = await resolveTarget(input.postgresId, input.database);
			return getPostgresRows(t, input).catch(toTrpcError);
		}),
	execute: protectedProcedure
		.input(
			target.extend({
				sql: z.string().min(1).max(5_000_000),
				transaction: z.boolean().default(false),
				maxRows: z.number().int().min(1).max(10_000).default(1000),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			await checkServicePermissionAndAccess(ctx, input.postgresId, {
				service: ["create"],
			});
			const t = await resolveTarget(input.postgresId, input.database);
			return runPostgresScript(t, input.sql, {
				transaction: input.transaction,
				maxRows: input.maxRows,
			}).catch(toTrpcError);
		}),
});
