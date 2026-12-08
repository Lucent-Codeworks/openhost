import Alert from "@cloudscape-design/components/alert";
import Badge from "@cloudscape-design/components/badge";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect, RhfToggle } from "~/components/kit/rhf";
import { RhfSchedule } from "~/components/kit/rhf-schedule";
import { Trigger } from "~/components/kit/trigger";
import { ComposeServiceField } from "~/components/shared/compose-service-field";
import { api } from "~/utils/api";

type DatabaseType =
	| "postgres"
	| "mariadb"
	| "mysql"
	| "mongo"
	| "web-server"
	| "libsql";

const COMPOSE_DATABASES = [
	{ value: "postgres", label: "PostgreSQL" },
	{ value: "mariadb", label: "MariaDB" },
	{ value: "mysql", label: "MySQL" },
	{ value: "mongo", label: "MongoDB" },
];

const ID_KEY: Record<DatabaseType, string> = {
	postgres: "postgresId",
	mariadb: "mariadbId",
	mysql: "mysqlId",
	mongo: "mongoId",
	libsql: "libsqlId",
	"web-server": "userId",
};

const defaultDatabase = (type: DatabaseType) =>
	type === "web-server" ? "dokploy" : type === "libsql" ? "iku.db" : "";

const Schema = z
	.object({
		destinationId: z.string().min(1, "Destination required"),
		schedule: z.string().min(1, "Schedule (Cron) required"),
		prefix: z.string().min(1, "Prefix required"),
		customName: z
			.string()
			.trim()
			.max(100, "Custom name must be 100 characters or less")
			.regex(
				/^([a-zA-Z0-9][a-zA-Z0-9._-]*)?$/,
				"Must start with a letter or number; only letters, numbers, dots, hyphens and underscores are allowed",
			)
			.optional(),
		enabled: z.boolean(),
		includeEncryptionKey: z.boolean(),
		database: z.string().min(1, "Database required"),
		keepLatestCount: z.preprocess(
			(v) => (v === "" || v == null ? undefined : Number(v)),
			z.number().int("Enter a whole number").min(0).optional(),
		),
		serviceName: z.string().nullable(),
		databaseType: z
			.enum(["postgres", "mariadb", "mysql", "mongo", "web-server", "libsql"])
			.optional(),
		backupType: z.enum(["database", "compose"]),
		metadata: z
			.object({
				postgres: z
					.object({
						databaseUser: z.string(),
					})
					.optional(),
				mariadb: z
					.object({
						databaseUser: z.string(),
						databasePassword: z.string(),
					})
					.optional(),
				mongo: z
					.object({
						databaseUser: z.string(),
						databasePassword: z.string(),
					})
					.optional(),
				mysql: z
					.object({
						databaseRootPassword: z.string(),
					})
					.optional(),
			})
			.optional(),
	})
	.superRefine((data, ctx) => {
		if (data.backupType === "compose" && !data.databaseType) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Database type is required for compose backups",
				path: ["databaseType"],
			});
		}

		if (data.backupType === "compose" && !data.serviceName) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Service name is required for compose backups",
				path: ["serviceName"],
			});
		}

		if (data.backupType === "compose" && data.databaseType) {
			if (data.databaseType === "postgres") {
				if (!data.metadata?.postgres?.databaseUser) {
					ctx.addIssue({
						code: z.ZodIssueCode.custom,
						message: "Database user is required for PostgreSQL",
						path: ["metadata", "postgres", "databaseUser"],
					});
				}
			} else if (data.databaseType === "mariadb") {
				if (!data.metadata?.mariadb?.databaseUser) {
					ctx.addIssue({
						code: z.ZodIssueCode.custom,
						message: "Database user is required for MariaDB",
						path: ["metadata", "mariadb", "databaseUser"],
					});
				}
				if (!data.metadata?.mariadb?.databasePassword) {
					ctx.addIssue({
						code: z.ZodIssueCode.custom,
						message: "Database password is required for MariaDB",
						path: ["metadata", "mariadb", "databasePassword"],
					});
				}
			} else if (data.databaseType === "mongo") {
				if (!data.metadata?.mongo?.databaseUser) {
					ctx.addIssue({
						code: z.ZodIssueCode.custom,
						message: "Database user is required for MongoDB",
						path: ["metadata", "mongo", "databaseUser"],
					});
				}
				if (!data.metadata?.mongo?.databasePassword) {
					ctx.addIssue({
						code: z.ZodIssueCode.custom,
						message: "Database password is required for MongoDB",
						path: ["metadata", "mongo", "databasePassword"],
					});
				}
			} else if (data.databaseType === "mysql") {
				if (!data.metadata?.mysql?.databaseRootPassword) {
					ctx.addIssue({
						code: z.ZodIssueCode.custom,
						message: "Root password is required for MySQL",
						path: ["metadata", "mysql", "databaseRootPassword"],
					});
				}
			}
		}
	});

interface Props {
	id?: string;
	backupId?: string;
	databaseType?: DatabaseType;
	refetch: () => void;
	backupType: "database" | "compose";
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleBackup = ({
	id,
	backupId,
	databaseType = "postgres",
	refetch,
	backupType = "database",
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setOpen = onOpenChange ?? setOwnOpen;

	const { data: destinations, isPending } = api.destination.all.useQuery();
	const { data: backup } = api.backup.one.useQuery(
		{ backupId: backupId ?? "" },
		{ enabled: !!backupId },
	);
	const create = api.backup.create.useMutation();
	const update = api.backup.update.useMutation();
	const saving = create.isPending || update.isPending;

	const form = useForm({
		defaultValues: {
			database: defaultDatabase(databaseType),
			destinationId: "",
			enabled: true,
			includeEncryptionKey: true,
			prefix: "/",
			customName: "",
			schedule: "",
			keepLatestCount: undefined as number | undefined,
			serviceName: null as string | null,
			databaseType: backupType === "compose" ? undefined : databaseType,
			backupType,
			metadata: {},
		},
		resolver: zodResolver(Schema),
	});
	const selectedDestination = destinations?.find(
		(d) => d.destinationId === form.watch("destinationId"),
	);
	const composeDatabase = form.watch("databaseType");

	useEffect(() => {
		form.reset({
			database: backup?.database || defaultDatabase(databaseType),
			destinationId: backup?.destinationId ?? "",
			enabled: backup?.enabled ?? true,
			includeEncryptionKey: backup?.includeEncryptionKey ?? true,
			prefix: backup?.prefix ?? "/",
			customName: backup?.customName ?? "",
			schedule: backup?.schedule ?? "",
			keepLatestCount: backup?.keepLatestCount ?? undefined,
			serviceName: backup?.serviceName ?? null,
			databaseType: backup?.databaseType ?? databaseType,
			backupType: backup?.backupType ?? backupType,
			metadata: backup?.metadata ?? {},
		});
	}, [form, backupId, backup]);

	const onSubmit = async (data: z.infer<typeof Schema>) => {
		const owner =
			backupType === "compose"
				? { composeId: id }
				: { [ID_KEY[databaseType]]: id };
		const payload = {
			destinationId: data.destinationId,
			prefix: data.prefix,
			customName: data.customName ?? "",
			schedule: data.schedule,
			enabled: data.enabled,
			includeEncryptionKey: data.includeEncryptionKey,
			database: data.database,
			keepLatestCount: data.keepLatestCount ?? null,
			databaseType: data.databaseType || databaseType,
			serviceName: data.serviceName,
			...owner,
			backupType,
			metadata: data.metadata,
		};
		await (backupId
			? update.mutateAsync({ ...payload, backupId })
			: create.mutateAsync(payload)
		)
			.then(() => {
				notify("success", {
					header: backupId ? "Backup updated" : "Backup created",
				});
				refetch();
				setOpen(false);
			})
			.catch(() => {
				notify("error", {
					header: backupId
						? "Couldn't update the backup"
						: "Couldn't create the backup",
				});
			});
	};

	const control = form.control;
	const lockedDatabase =
		databaseType === "web-server" || databaseType === "libsql";

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setOpen(true)}>{children}</Trigger>
			) : (
				open === undefined && (
					<Button iconName="add-plus" onClick={() => setOpen(true)}>
						Create backup
					</Button>
				)
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setOpen(false)}
				size="medium"
				header={
					<Header
						description={
							backupId
								? "Change where and when this backup runs."
								: "Back up the database to a destination on a schedule."
						}
					>
						{backupId ? "Edit backup" : "Create backup"}
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel={backupId ? "Save" : "Create"}
						onPrimary={() => form.handleSubmit(onSubmit)()}
						loading={saving}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						form.handleSubmit(onSubmit)();
					}}
				>
					<SpaceBetween size="l">
						{backupType === "compose" && (
							<RhfSelect
								control={control}
								name="databaseType"
								label="Database type"
								placeholder="Select a database type"
								options={COMPOSE_DATABASES}
							/>
						)}
						<RhfSelect
							control={control}
							name="destinationId"
							label={
								<SpaceBetween direction="horizontal" size="xs">
									Destination
									{selectedDestination?.encryptionEnabled && (
										<Badge color="green">Encrypted</Badge>
									)}
								</SpaceBetween>
							}
							placeholder="Select a destination"
							filtering
							statusType={isPending ? "loading" : "finished"}
							empty="No destinations"
							options={(destinations ?? []).map((d) => ({
								value: d.destinationId,
								label: d.name,
							}))}
						/>
						{databaseType === "web-server" &&
							selectedDestination?.encryptionEnabled && (
								<Alert type="info">
									The encryption key is stored in this server's database, which
									is part of this backup. To restore it on a new installation,
									create a destination with the key you saved elsewhere.
								</Alert>
							)}
						{backupType === "compose" && (
							<ComposeServiceField
								control={control}
								name="serviceName"
								composeId={backup?.composeId ?? id ?? ""}
								label="Service name"
								enabled={isOpen}
							/>
						)}
						<RhfInput
							control={control}
							name="database"
							label="Database"
							disabled={lockedDatabase}
						/>
						<RhfSchedule control={control} name="schedule" />
						<RhfInput
							control={control}
							name="prefix"
							label="Destination prefix"
							placeholder="backups/"
							description="Path in the bucket where backups are stored. Each service gets its own folder inside it."
						/>
						<RhfInput
							control={control}
							name="customName"
							label="Custom file name"
							placeholder="my-backup"
							optional
							description='Added before the generated timestamp, e.g. "...-my-backup-2026-08-03T20-58-22-123Z.sql.gz". Letters, numbers, dots, hyphens and underscores only.'
						/>
						<RhfInput
							control={control}
							name="keepLatestCount"
							label="Keep the latest"
							type="number"
							optional
							description="Only keep this many backups in the destination. Leave empty to keep all of them."
						/>
						<RhfToggle
							control={control}
							name="enabled"
							label="Enabled"
							description="Run this backup on its schedule."
						/>
						{databaseType === "web-server" && (
							<RhfToggle
								control={control}
								name="includeEncryptionKey"
								label="Include encryption key"
								description="Stores the encryption key in the backup so environment variables can be restored on a new server. Anyone with the backup file can decrypt them."
							/>
						)}
						{backupType === "compose" && composeDatabase === "postgres" && (
							<RhfInput
								control={control}
								name="metadata.postgres.databaseUser"
								label="Database user"
								placeholder="postgres"
							/>
						)}
						{backupType === "compose" &&
							(composeDatabase === "mariadb" ||
								composeDatabase === "mongo") && (
								<>
									<RhfInput
										control={control}
										name={`metadata.${composeDatabase}.databaseUser`}
										label="Database user"
										placeholder={composeDatabase}
									/>
									<RhfInput
										control={control}
										name={`metadata.${composeDatabase}.databasePassword`}
										label="Database password"
										type="password"
									/>
								</>
							)}
						{backupType === "compose" && composeDatabase === "mysql" && (
							<RhfInput
								control={control}
								name="metadata.mysql.databaseRootPassword"
								label="Root password"
								type="password"
							/>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
