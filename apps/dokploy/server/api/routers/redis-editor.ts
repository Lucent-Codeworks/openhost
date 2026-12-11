import {
	applyRedisChanges,
	DatabaseEditorError,
	findRedisById,
	getRedisKey,
	getRedisOverview,
	getRedisServerDetails,
	type RedisTarget,
	runRedisCommands,
	scanRedisKeys,
} from "@dokploy/server";
import {
	checkServiceAccess,
	checkServicePermissionAndAccess,
} from "@dokploy/server/services/permission";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

const target = z.object({
	redisId: z.string().min(1),
	db: z.number().int().min(0).max(100_000).default(0),
});

const MAX_VALUE = 16_000_000;

const text = z.object({
	v: z.string().max(MAX_VALUE),
	b: z.literal(true).optional(),
});

const key = z.object({
	v: z.string().min(1).max(64_000),
	b: z.literal(true).optional(),
});

const streamId = z.string().regex(/^(\*|\d+(-(\d+|\*))?)$/);

const change = z.discriminatedUnion("op", [
	z.object({ op: z.literal("set"), value: text, expect: text.nullable() }),
	z.object({
		op: z.literal("jsonset"),
		value: z.string().max(MAX_VALUE),
		expect: z.string().max(MAX_VALUE),
	}),
	z.object({
		op: z.literal("hset"),
		field: text,
		value: text,
		expect: text.nullable(),
	}),
	z.object({ op: z.literal("hdel"), field: text, expect: text }),
	z.object({
		op: z.literal("lset"),
		index: z.number().int().min(0),
		value: text,
		expect: text,
	}),
	z.object({
		op: z.literal("ldel"),
		index: z.number().int().min(0),
		expect: text,
	}),
	z.object({
		op: z.literal("push"),
		side: z.enum(["left", "right"]),
		value: text,
	}),
	z.object({ op: z.literal("sadd"), member: text }),
	z.object({ op: z.literal("srem"), member: text }),
	z.object({
		op: z.literal("zadd"),
		member: text,
		score: z
			.string()
			.regex(/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$|^[-+]?inf$/),
		expect: z.string().nullable(),
	}),
	z.object({ op: z.literal("zrem"), member: text }),
	z.object({
		op: z.literal("xadd"),
		id: streamId,
		fields: z
			.array(z.tuple([text, text]))
			.min(1)
			.max(10_000),
	}),
	z.object({ op: z.literal("xdel"), id: streamId }),
]);

// The editor shows the server's config to anyone who can read the service;
// these hold passwords.
const SECRET_CONFIG = new Set(["requirepass", "masterauth", "masteruser"]);

const resolve = async (redisId: string, db: number) => {
	const service = await findRedisById(redisId);
	return {
		appName: service.appName,
		serverId: service.serverId,
		password: service.databasePassword,
		db,
	} satisfies RedisTarget;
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

/** Key browsing and editing for Redis services. */
export const redisEditorRouter = createTRPCRouter({
	overview: protectedProcedure.input(target).query(async ({ input, ctx }) => {
		await checkServiceAccess(ctx, input.redisId, "read");
		const t = await resolve(input.redisId, input.db);
		return getRedisOverview(t).catch(toTrpcError);
	}),
	server: protectedProcedure.input(target).query(async ({ input, ctx }) => {
		await checkServiceAccess(ctx, input.redisId, "read");
		const t = await resolve(input.redisId, input.db);
		const details = await getRedisServerDetails(t).catch(toTrpcError);
		return {
			...details,
			config: details.config.map(
				([name, value]) =>
					[name, SECRET_CONFIG.has(name) && value ? "********" : value] as [
						string,
						string,
					],
			),
		};
	}),
	keys: protectedProcedure
		.input(
			target.extend({
				cursor: z.string().regex(/^\d+$/).default("0"),
				pattern: z.string().max(4096).default("*"),
				type: z.string().max(64).default(""),
				count: z.number().int().min(1).max(5000).default(500),
			}),
		)
		.query(async ({ input, ctx }) => {
			await checkServiceAccess(ctx, input.redisId, "read");
			const t = await resolve(input.redisId, input.db);
			return scanRedisKeys(t, input).catch(toTrpcError);
		}),
	key: protectedProcedure
		// REST GET inputs must be scalar query params; the transformed `key` would make
		// building the OpenAPI handler throw and take down every /api route.
		.meta({
			openapi: {
				path: "/redisEditor.key",
				method: "GET",
				override: true,
				enabled: false,
			},
		})
		.input(
			target.extend({
				key,
				cursor: z.string().max(64).default("0"),
				offset: z.number().int().min(0).default(0),
				limit: z.number().int().min(1).max(10_000).default(500),
				match: z.string().max(4096).default("*"),
			}),
		)
		.query(async ({ input, ctx }) => {
			await checkServiceAccess(ctx, input.redisId, "read");
			const t = await resolve(input.redisId, input.db);
			return getRedisKey(t, input.key, input).catch(toTrpcError);
		}),
	applyChanges: protectedProcedure
		.input(
			target.extend({
				key,
				type: z.string().min(1).max(64),
				changes: z.array(change).min(1).max(10_000),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			await checkServicePermissionAndAccess(ctx, input.redisId, {
				service: ["create"],
			});
			const t = await resolve(input.redisId, input.db);
			return applyRedisChanges(t, input.key, input.type, input.changes).catch(
				toTrpcError,
			);
		}),
	run: protectedProcedure
		.input(
			target.extend({
				script: z.string().min(1).max(MAX_VALUE),
				timeoutMs: z.number().int().min(1000).max(300_000).default(30_000),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			await checkServicePermissionAndAccess(ctx, input.redisId, {
				service: ["create"],
			});
			const t = await resolve(input.redisId, input.db);
			return runRedisCommands(t, input.script, {
				timeoutMs: input.timeoutMs,
			}).catch(toTrpcError);
		}),
});
