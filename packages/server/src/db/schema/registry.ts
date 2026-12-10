import { relations } from "drizzle-orm";
import { pgEnum, pgTable, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { nanoid } from "nanoid";
import { z } from "zod";
import { organization } from "./account";
import { applications } from "./application";
import { server } from "./server";

export const registryType = pgEnum("RegistryType", ["selfHosted", "cloud"]);

export const registry = pgTable("registry", {
	registryId: text("registryId")
		.notNull()
		.primaryKey()
		.$defaultFn(() => nanoid()),
	registryName: text("registryName").notNull(),
	imagePrefix: text("imagePrefix"),
	username: text("username").notNull(),
	password: text("password").notNull(),
	registryUrl: text("registryUrl").notNull().default(""),
	createdAt: text("createdAt")
		.notNull()
		.$defaultFn(() => new Date().toISOString()),
	registryType: registryType("selfHosted").notNull().default("cloud"),
	organizationId: text("organizationId")
		.notNull()
		.references(() => organization.id, { onDelete: "cascade" }),
	// Self-hosted registries only. A null swarmServerId means the openhost
	// host's own swarm. These are fixed at creation: moving a registry to
	// another node would leave its image data behind.
	swarmServerId: text("swarmServerId").references(() => server.serverId, {
		onDelete: "cascade",
	}),
	swarmNodeId: text("swarmNodeId"),
	appName: text("appName"),
});

export const registryRelations = relations(registry, ({ one, many }) => ({
	swarmServer: one(server, {
		fields: [registry.swarmServerId],
		references: [server.serverId],
	}),
	applications: many(applications, {
		relationName: "applicationRegistry",
	}),
	buildApplications: many(applications, {
		relationName: "applicationBuildRegistry",
	}),
	rollbackApplications: many(applications, {
		relationName: "applicationRollbackRegistry",
	}),
}));

// Registry usernames should NOT be lowercased.
// Some registries (e.g. AWS ECR) require a specific case: the username must be
// exactly "AWS" (uppercase) for ECR authentication. Docker Hub usernames are
// case-insensitive for login, so preserving case is safe for all providers.
const registryUsernameSchema = z.string().trim().min(1);

// Registry URLs must be hostname[:port] only — no shell metacharacters
// Empty string is allowed (means default/Docker Hub registry)
const registryUrlSchema = z
	.string()
	.refine(
		(val) =>
			val === "" ||
			/^[a-zA-Z0-9]([a-zA-Z0-9._-]*[a-zA-Z0-9])?(:\d{1,5})?$/.test(val),
		"Registry URL must be a valid hostname or hostname:port (e.g. registry.example.com or localhost:5000)",
	);

const createSchema = createInsertSchema(registry, {
	registryName: z.string().min(1),
	username: registryUsernameSchema,
	password: z.string().min(1),
	registryUrl: registryUrlSchema,
	organizationId: z.string().min(1),
	registryId: z.string().min(1),
	registryType: z.enum(["cloud"]),
	imagePrefix: z.string().nullable().optional(),
});

export const apiCreateRegistry = createSchema
	.pick({})
	.extend({
		registryName: z.string().min(1),
		username: registryUsernameSchema,
		password: z.string().min(1),
		registryUrl: registryUrlSchema,
		registryType: z.enum(["cloud"]),
		imagePrefix: z.string().nullable().optional(),
	})
	.required()
	.extend({
		serverId: z.string().optional(),
	});

export const apiTestRegistry = createSchema.pick({}).extend({
	registryName: z.string().optional(),
	username: registryUsernameSchema,
	password: z.string().min(1),
	registryUrl: registryUrlSchema,
	registryType: z.enum(["cloud"]),
	imagePrefix: z.string().nullable().optional(),
	serverId: z.string().optional(),
});

export const apiTestRegistryById = createSchema
	.pick({
		registryId: true,
	})
	.extend({
		serverId: z.string().optional(),
	});

export const apiRemoveRegistry = createSchema
	.pick({
		registryId: true,
	})
	.required();

export const apiFindOneRegistry = z.object({
	registryId: z.string().min(1),
});

export const apiUpdateRegistry = createSchema
	.partial()
	.omit({
		organizationId: true,
		createdAt: true,
		swarmServerId: true,
		swarmNodeId: true,
		appName: true,
	})
	.extend({
		registryId: z.string().min(1),
		serverId: z.string().optional(),
	});

const registryDomainSchema = z
	.string()
	.trim()
	.min(1, "Domain is required")
	.regex(
		/^(?=.{1,253}$)([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/,
		"Enter a domain name such as registry.example.com",
	);

// htpasswd entries are user:hash, so a colon in the username breaks parsing.
const selfHostedUsernameSchema = z
	.string()
	.trim()
	.min(1)
	.regex(
		/^[a-zA-Z0-9._-]+$/,
		"Use letters, numbers, dots, dashes or underscores",
	);

export const apiCreateSelfHostedRegistry = z.object({
	registryName: z.string().min(1),
	registryUrl: registryDomainSchema,
	username: selfHostedUsernameSchema,
	password: z.string().min(8, "Use at least 8 characters"),
	imagePrefix: z.string().nullable().optional(),
	swarmServerId: z.string().nullable(),
	swarmNodeId: z.string().min(1),
});

export const apiUpdateSelfHostedRegistry = z.object({
	registryId: z.string().min(1),
	registryName: z.string().min(1).optional(),
	registryUrl: registryDomainSchema.optional(),
	username: selfHostedUsernameSchema.optional(),
	password: z.string().min(8, "Use at least 8 characters").optional(),
	imagePrefix: z.string().nullable().optional(),
});
