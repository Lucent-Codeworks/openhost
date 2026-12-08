import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tiles from "@cloudscape-design/components/tiles";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { Controller, type Resolver, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { DB_ENGINE_ICONS } from "~/components/icons/data-tools-icons";
import { ModalFooter } from "~/components/kit/modal-footer";
import {
	RhfInput,
	RhfSelect,
	RhfTextarea,
	RhfToggle,
} from "~/components/kit/rhf";
import { generateRandomPassword } from "~/lib/password-utils";
import { slugify } from "~/lib/slug";
import { api } from "~/utils/api";
import { APP_NAME_MESSAGE, APP_NAME_REGEX } from "~/utils/schema";
import { NameField, ServerField, toServerId } from "./new-service-fields";

type DbType = z.infer<typeof mySchema>["type"];

const dockerImageDefaultPlaceholder: Record<DbType, string> = {
	mongo: "mongo:8",
	libsql: "ghcr.io/tursodatabase/libsql-server:v0.24.32",
	mariadb: "mariadb:11",
	mysql: "mysql:8",
	postgres: "postgres:18",
	redis: "redis:8",
};

const databasesUserDefaultPlaceholder: Record<
	Exclude<DbType, "redis">,
	string
> = {
	libsql: "libsql",
	mariadb: "mariadb",
	mongo: "mongo",
	mysql: "mysql",
	postgres: "postgres",
};

const baseDatabaseSchema = z.object({
	name: z.string().min(1, "Name required"),
	appName: z
		.string()
		.min(1, {
			message: "App name is required",
		})
		.regex(APP_NAME_REGEX, {
			message: APP_NAME_MESSAGE,
		}),
	databasePassword: z
		.string()
		.regex(/^[a-zA-Z0-9@#%^&*()_+\-=[\]{}|;:,.<>?~`]*$/, {
			message:
				"Password contains invalid characters. Please avoid: $ ! ' \" \\ / and space characters for database compatibility",
		}),
	dockerImage: z.string(),
	description: z.string().nullable(),
	serverId: z.string().nullable(),
});

const mySchema = z
	.discriminatedUnion("type", [
		z
			.object({
				type: z.literal("libsql"),
				dockerImage: z
					.string()
					.default("ghcr.io/tursodatabase/libsql-server:v0.24.32"),
				databaseUser: z.string().default("libsql"),
				sqldNode: z.enum(["primary", "replica"]).default("primary"),
				sqldPrimaryUrl: z.string().optional(),
				enableNamespaces: z.boolean().default(false),
			})
			.merge(baseDatabaseSchema),
		z
			.object({
				type: z.literal("mariadb"),
				dockerImage: z.string().default("mariadb:4"),
				databaseRootPassword: z
					.string()
					.regex(/^[a-zA-Z0-9@#%^&*()_+\-=[\]{}|;:,.<>?~`]*$/, {
						message:
							"Password contains invalid characters. Please avoid: $ ! ' \" \\ / and space characters for database compatibility",
					})
					.optional(),
				databaseUser: z.string().default("mariadb"),
				databaseName: z.string().default("mariadb"),
			})
			.merge(baseDatabaseSchema),
		z
			.object({
				type: z.literal("mongo"),
				databaseUser: z.string().default("mongo"),
				replicaSets: z.boolean().default(false),
			})
			.merge(baseDatabaseSchema),
		z
			.object({
				type: z.literal("mysql"),
				databaseRootPassword: z
					.string()
					.regex(/^[a-zA-Z0-9@#%^&*()_+\-=[\]{}|;:,.<>?~`]*$/, {
						message:
							"Password contains invalid characters. Please avoid: $ ! ' \" \\ / and space characters for database compatibility",
					})
					.optional(),
				databaseUser: z.string().default("mysql"),
				databaseName: z.string().default("mysql"),
			})
			.merge(baseDatabaseSchema),
		z
			.object({
				type: z.literal("postgres"),
				databaseName: z.string().default("postgres"),
				databaseUser: z.string().default("postgres"),
			})
			.merge(baseDatabaseSchema),
		z
			.object({
				type: z.literal("redis"),
			})
			.merge(baseDatabaseSchema),
	])
	.superRefine((data, ctx) => {
		if (data.type === "libsql") {
			if (data.sqldNode === "replica" && !data.sqldPrimaryUrl) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["sqldPrimaryUrl"],
					message: "sqldPrimaryUrl is required when sqldNode is 'replica'.",
				});
			}
			if (data.sqldNode !== "replica" && data.sqldPrimaryUrl) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["sqldPrimaryUrl"],
					message:
						"sqldPrimaryUrl should not be provided when sqldNode is not 'replica'.",
				});
			}
		}
	});

const ENGINES: { value: DbType; label: string }[] = [
	{ value: "postgres", label: "PostgreSQL" },
	{ value: "mysql", label: "MySQL" },
	{ value: "mariadb", label: "MariaDB" },
	{ value: "mongo", label: "MongoDB" },
	{ value: "redis", label: "Redis" },
	{ value: "libsql", label: "libSQL" },
];

type AddDatabase = z.infer<typeof mySchema>;

// The fields of every engine at once; the schema narrows them on submit.
type FormValues = {
	type: DbType;
	name: string;
	appName: string;
	databasePassword: string;
	dockerImage: string;
	description: string | null;
	serverId: string | null;
	databaseUser?: string;
	databaseName?: string;
	databaseRootPassword?: string;
	sqldNode?: "primary" | "replica";
	sqldPrimaryUrl?: string;
	enableNamespaces?: boolean;
	replicaSets?: boolean;
};

interface Props {
	environmentId: string;
	projectName?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const AddDatabase = ({
	environmentId,
	projectName,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const slug = slugify(projectName);
	const mutations = {
		libsql: api.libsql.create.useMutation(),
		mariadb: api.mariadb.create.useMutation(),
		mongo: api.mongo.create.useMutation(),
		mysql: api.mysql.create.useMutation(),
		postgres: api.postgres.create.useMutation(),
		redis: api.redis.create.useMutation(),
	};

	const defaults: FormValues = {
		type: "postgres",
		dockerImage: "",
		name: "",
		appName: `${slug}-`,
		databasePassword: "",
		description: "",
		databaseName: "",
		databaseUser: "",
		serverId: null,
	};
	const form = useForm<FormValues, unknown, AddDatabase>({
		defaultValues: defaults,
		resolver: zodResolver(mySchema) as Resolver<
			FormValues,
			unknown,
			AddDatabase
		>,
	});
	const sqldNode = form.watch("sqldNode");
	const type = form.watch("type");
	const mutation = mutations[type];

	useEffect(() => {
		if (open) form.reset(defaults);
		// Only a fresh open resets; the defaults object changes every render.
	}, [open]);

	const onSubmit = async (data: AddDatabase) => {
		const common = {
			name: data.name,
			appName: data.appName,
			dockerImage: data.dockerImage || dockerImageDefaultPlaceholder[data.type],
			environmentId,
			description: data.description,
			serverId: toServerId(data.serverId) ?? null,
		};
		const user = (t: Exclude<DbType, "redis">, value?: string) =>
			value || databasesUserDefaultPlaceholder[t];

		try {
			switch (data.type) {
				case "libsql":
					await mutations.libsql.mutateAsync({
						...common,
						sqldNode: data.sqldNode,
						sqldPrimaryUrl: data.sqldPrimaryUrl ?? null,
						enableNamespaces: data.enableNamespaces,
						databasePassword: data.databasePassword,
						databaseUser: user("libsql", data.databaseUser),
					});
					break;
				case "mariadb":
					await mutations.mariadb.mutateAsync({
						...common,
						databasePassword: data.databasePassword,
						databaseRootPassword: data.databaseRootPassword || "",
						databaseName: data.databaseName || "mariadb",
						databaseUser: user("mariadb", data.databaseUser),
					});
					break;
				case "mongo":
					await mutations.mongo.mutateAsync({
						...common,
						databasePassword: data.databasePassword,
						databaseUser: user("mongo", data.databaseUser),
						replicaSets: data.replicaSets,
					});
					break;
				case "mysql":
					await mutations.mysql.mutateAsync({
						...common,
						databasePassword: data.databasePassword,
						databaseName: data.databaseName || "mysql",
						databaseUser: user("mysql", data.databaseUser),
						databaseRootPassword: data.databaseRootPassword || "",
					});
					break;
				case "postgres":
					await mutations.postgres.mutateAsync({
						...common,
						databasePassword: data.databasePassword,
						databaseName: data.databaseName || "postgres",
						databaseUser: user("postgres", data.databaseUser),
					});
					break;
				case "redis":
					await mutations.redis.mutateAsync({
						...common,
						databasePassword: data.databasePassword,
					});
					break;
			}
			notify("success", { header: `Database ${data.name} created` });
			await utils.environment.one.invalidate({ environmentId });
			onOpenChange(false);
		} catch {
			// The mutation's error is shown inline above the form.
		}
	};

	const generate = (field: "databasePassword" | "databaseRootPassword") => (
		<Button
			formAction="none"
			iconName="refresh"
			onClick={() =>
				form.setValue(field, generateRandomPassword(), { shouldValidate: true })
			}
		>
			Generate
		</Button>
	);

	const hasName = type === "mariadb" || type === "mysql" || type === "postgres";
	const hasRoot = type === "mariadb" || type === "mysql";

	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			size="large"
			header={
				<Header description="Run a managed database container in this environment.">
					Create database
				</Header>
			}
			footer={
				<ModalFooter
					onCancel={() => onOpenChange(false)}
					primaryLabel="Create database"
					onPrimary={form.handleSubmit(onSubmit)}
					loading={form.formState.isSubmitting}
				/>
			}
		>
			<form onSubmit={form.handleSubmit(onSubmit)}>
				<SpaceBetween size="l">
					{mutation.isError && (
						<Alert type="error" header="Couldn't create the database">
							{mutation.error?.message}
						</Alert>
					)}
					<Controller
						control={form.control}
						name="type"
						render={({ field }) => (
							<FormField label="Engine" stretch>
								<Tiles
									value={field.value}
									onChange={({ detail }) =>
										field.onChange(detail.value as DbType)
									}
									columns={3}
									items={ENGINES.map((engine) => {
										const Icon = DB_ENGINE_ICONS[engine.value];
										return {
											value: engine.value,
											label: engine.label,
											image: <Icon className="size-8" />,
										};
									})}
								/>
							</FormField>
						)}
					/>
					<NameField
						control={form.control}
						setValue={form.setValue}
						projectSlug={slug}
					/>
					<ServerField control={form.control} name="serverId" />
					<RhfInput
						control={form.control}
						name="appName"
						label="App name"
						description="The name of the Docker Swarm service."
					/>
					<RhfTextarea
						control={form.control}
						name="description"
						label="Description"
						optional
					/>
					{hasName && (
						<RhfInput
							control={form.control}
							name="databaseName"
							label="Database name"
							placeholder={`Default ${type}`}
							optional
						/>
					)}
					{type === "libsql" && (
						<RhfSelect
							control={form.control}
							name="sqldNode"
							label="Node role"
							options={[
								{ value: "primary", label: "Primary" },
								{ value: "replica", label: "Replica" },
							]}
						/>
					)}
					{type === "libsql" && sqldNode === "replica" && (
						<RhfInput
							control={form.control}
							name="sqldPrimaryUrl"
							label="Primary URL"
							placeholder="https://<host>:<port>"
						/>
					)}
					{type === "libsql" && (
						<RhfToggle
							control={form.control}
							name="enableNamespaces"
							label="Enable namespaces"
						/>
					)}
					{type !== "redis" && (
						<RhfInput
							control={form.control}
							name="databaseUser"
							label="Database user"
							placeholder={`Default ${databasesUserDefaultPlaceholder[type]}`}
							optional
						/>
					)}
					<RhfInput
						control={form.control}
						name="databasePassword"
						label="Database password"
						type="password"
						autoComplete="new-password"
						secondaryControl={generate("databasePassword")}
					/>
					{hasRoot && (
						<RhfInput
							control={form.control}
							name="databaseRootPassword"
							label="Root password"
							type="password"
							autoComplete="new-password"
							optional
							secondaryControl={generate("databaseRootPassword")}
						/>
					)}
					<RhfInput
						control={form.control}
						name="dockerImage"
						label="Docker image"
						placeholder={`Default ${dockerImageDefaultPlaceholder[type]}`}
						optional
					/>
					{type === "mongo" && (
						<RhfToggle
							control={form.control}
							name="replicaSets"
							label="Use replica sets"
						/>
					)}
				</SpaceBetween>
			</form>
		</Modal>
	);
};
