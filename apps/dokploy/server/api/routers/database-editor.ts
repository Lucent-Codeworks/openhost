import {
	DatabaseEditorError,
	EDITOR_FILTER_OPERATORS,
	type EditorCatalog,
	type EditorRowsQuery,
	type EditorRowsResult,
	type EditorScriptResult,
	findMariadbById,
	findMySqlById,
	findPostgresById,
	getMysqlCatalog,
	getMysqlRows,
	getPostgresCatalog,
	getPostgresRows,
	listMysqlDatabases,
	listPostgresDatabases,
	runMysqlScript,
	runPostgresScript,
} from "@dokploy/server";
import {
	checkServiceAccess,
	checkServicePermissionAndAccess,
} from "@dokploy/server/services/permission";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

export const EDITOR_ENGINES = ["postgres", "mysql", "mariadb"] as const;

// psql reads a database name containing "=" or a URI scheme as a connection
// string, which could point the session at another host.
const databaseName = z
	.string()
	.min(1)
	.max(64)
	.refine((name) => !name.includes("=") && !/^postgres(ql)?:/i.test(name), {
		message: "Invalid database name",
	});

const target = z.object({
	engine: z.enum(EDITOR_ENGINES),
	serviceId: z.string().min(1),
	database: databaseName.optional(),
});

type RunOptions = {
	transaction: boolean;
	maxRows: number;
	continueOnError: boolean;
};

type Engine = {
	defaultDatabase: string;
	databases: () => Promise<
		{ name: string; owner: string; size: number; encoding: string }[]
	>;
	catalog: () => Promise<EditorCatalog>;
	rows: (query: EditorRowsQuery) => Promise<EditorRowsResult>;
	run: (sql: string, options: RunOptions) => Promise<EditorScriptResult>;
};

const resolveEngine = async (
	engine: (typeof EDITOR_ENGINES)[number],
	serviceId: string,
	database?: string,
): Promise<Engine> => {
	if (engine === "postgres") {
		const service = await findPostgresById(serviceId);
		const t = {
			appName: service.appName,
			serverId: service.serverId,
			user: service.databaseUser,
			database: database ?? service.databaseName,
		};
		return {
			defaultDatabase: t.database,
			databases: () => listPostgresDatabases(t),
			catalog: () => getPostgresCatalog(t),
			rows: (query) => getPostgresRows(t, query),
			run: (sql, options) => runPostgresScript(t, sql, options),
		};
	}
	const service =
		engine === "mysql"
			? await findMySqlById(serviceId)
			: await findMariadbById(serviceId);
	const t = {
		appName: service.appName,
		serverId: service.serverId,
		password: service.databaseRootPassword,
		database: database ?? service.databaseName,
	};
	return {
		defaultDatabase: t.database,
		databases: () => listMysqlDatabases(t),
		catalog: () => getMysqlCatalog(t),
		rows: (query) => getMysqlRows(t, query),
		run: (sql, options) => runMysqlScript(t, sql, options),
	};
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

/** Data and schema editing for database services; one engine per request. */
export const databaseEditorRouter = createTRPCRouter({
	databases: protectedProcedure.input(target).query(async ({ input, ctx }) => {
		await checkServiceAccess(ctx, input.serviceId, "read");
		const engine = await resolveEngine(
			input.engine,
			input.serviceId,
			input.database,
		);
		return {
			default: engine.defaultDatabase,
			databases: await engine.databases().catch(toTrpcError),
		};
	}),
	catalog: protectedProcedure.input(target).query(async ({ input, ctx }) => {
		await checkServiceAccess(ctx, input.serviceId, "read");
		const engine = await resolveEngine(
			input.engine,
			input.serviceId,
			input.database,
		);
		return engine.catalog().catch(toTrpcError);
	}),
	rows: protectedProcedure
		// REST GET inputs must be scalar query params; the `filters` array would make
		// building the OpenAPI handler throw and take down every /api route.
		.meta({
			openapi: {
				path: "/databaseEditor.rows",
				method: "GET",
				override: true,
				enabled: false,
			},
		})
		.input(
			target.extend({
				schema: z.string().min(1),
				table: z.string().min(1),
				columns: z.array(z.string().min(1)).max(4096),
				withCtid: z.boolean().default(false),
				hexColumns: z.array(z.string().min(1)).max(4096).default([]),
				filters: z
					.array(
						z.object({
							column: z.string().min(1),
							operator: z.enum(EDITOR_FILTER_OPERATORS),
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
			await checkServiceAccess(ctx, input.serviceId, "read");
			const engine = await resolveEngine(
				input.engine,
				input.serviceId,
				input.database,
			);
			return engine.rows(input).catch(toTrpcError);
		}),
	execute: protectedProcedure
		.input(
			target.extend({
				sql: z.string().min(1).max(5_000_000),
				transaction: z.boolean().default(false),
				maxRows: z.number().int().min(1).max(10_000).default(1000),
				/** Keep running after a failed statement (MySQL/MariaDB only). */
				continueOnError: z.boolean().default(false),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			await checkServicePermissionAndAccess(ctx, input.serviceId, {
				service: ["create"],
			});
			const engine = await resolveEngine(
				input.engine,
				input.serviceId,
				input.database,
			);
			return engine
				.run(input.sql, {
					transaction: input.transaction,
					maxRows: input.maxRows,
					continueOnError: input.continueOnError,
				})
				.catch(toTrpcError);
		}),
});
