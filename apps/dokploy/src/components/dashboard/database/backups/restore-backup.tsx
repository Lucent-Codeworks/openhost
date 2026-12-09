import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { ComposeServiceField } from "~/components/shared/compose-service-field";
import { api } from "~/utils/api";
import type { ServiceType } from "../../application/advanced/show-resources";
import { type LogLine, parseLogs } from "../../docker/logs/utils";
import { VirtualLogList } from "../../docker/logs/virtual-log-list";
import { BackupFileField } from "./backup-file-field";

type DatabaseType =
	| Exclude<ServiceType, "application" | "redis">
	| "web-server";

interface Props {
	id: string;
	databaseType?: DatabaseType;
	serverId?: string | null;
	backupType?: "database" | "compose";
	trigger?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

const COMPOSE_DATABASES = [
	{ value: "postgres", label: "PostgreSQL" },
	{ value: "mariadb", label: "MariaDB" },
	{ value: "mongo", label: "MongoDB" },
	{ value: "mysql", label: "MySQL" },
];

const RestoreBackupSchema = z
	.object({
		destinationId: z.string().min(1, {
			message: "Destination is required",
		}),
		backupFile: z.string().min(1, {
			message: "Backup file is required",
		}),
		databaseName: z.string().min(1, {
			message: "Database name is required",
		}),
		databaseType: z
			.enum(["postgres", "mariadb", "mysql", "mongo", "web-server", "libsql"])
			.optional(),
		backupType: z.enum(["database", "compose"]).default("database"),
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
				serviceName: z.string().optional(),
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

		if (data.backupType === "compose" && !data.metadata?.serviceName) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Service name is required for compose backups",
				path: ["metadata", "serviceName"],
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

export const RestoreBackup = ({
	id,
	databaseType,
	serverId,
	backupType = "database",
	trigger,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const [logs, setLogs] = useState<LogLine[]>([]);
	const [isRestoring, setIsRestoring] = useState(false);

	const { data: destinations = [] } = api.destination.all.useQuery(undefined, {
		enabled: visible,
	});

	const form = useForm({
		defaultValues: {
			destinationId: "",
			backupFile: "",
			databaseName:
				databaseType === "web-server"
					? "dokploy"
					: databaseType === "libsql"
						? "iku.db"
						: "",
			databaseType:
				backupType === "compose" ? ("postgres" as DatabaseType) : databaseType,
			backupType,
			metadata: {} as z.infer<typeof RestoreBackupSchema>["metadata"],
		},
		resolver: zodResolver(RestoreBackupSchema),
	});
	const control = form.control;
	const [
		destinationId,
		databaseName,
		backupFile,
		currentDatabaseType,
		metadata,
	] = useWatch({
		control,
		name: [
			"destinationId",
			"databaseName",
			"backupFile",
			"databaseType",
			"metadata",
		],
	});

	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
		if (!next) {
			setLogs([]);
			setIsRestoring(false);
		}
	};

	const ensureVerified = api.sensitiveAction.ensureVerified.useMutation();

	api.backup.restoreBackupWithLogs.useSubscription(
		{
			databaseId: id,
			databaseType: currentDatabaseType as DatabaseType,
			databaseName,
			backupFile,
			destinationId,
			backupType,
			metadata,
		},
		{
			enabled: isRestoring,
			onData(log) {
				if (log === "Restore completed successfully!") setIsRestoring(false);
				setLogs((prev) => [...prev, ...parseLogs(log)]);
			},
			onError(error) {
				console.error("Restore logs error:", error);
				setIsRestoring(false);
			},
		},
	);

	const onSubmit = form.handleSubmit(async () => {
		try {
			await ensureVerified.mutateAsync();
		} catch (error) {
			notify("error", {
				header: "Restore cancelled",
				content: error instanceof Error ? error.message : undefined,
			});
			return;
		}
		setLogs([]);
		setIsRestoring(true);
	});

	return (
		<>
			{trigger ? (
				<Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>
			) : (
				open === undefined && (
					<Button iconName="undo" onClick={() => setVisible(true)}>
						Restore backup
					</Button>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size={logs.length > 0 ? "large" : "medium"}
				header={
					<Header description="Pick a destination and a backup file to restore.">
						Restore backup
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						cancelLabel={logs.length > 0 ? "Close" : "Cancel"}
						primaryLabel="Restore"
						onPrimary={onSubmit}
						loading={isRestoring || ensureVerified.isPending}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						onSubmit();
					}}
				>
					<SpaceBetween size="l">
						<RhfSelect
							control={control}
							name="destinationId"
							label="Destination"
							placeholder="Choose a destination"
							filtering
							empty="No destinations"
							options={destinations.map((d) => ({
								value: d.destinationId,
								label: d.name,
							}))}
						/>
						<BackupFileField
							control={control}
							name="backupFile"
							destinationId={destinationId}
							serverId={serverId}
							enabled={visible}
						/>
						<RhfInput
							control={control}
							name="databaseName"
							label="Database name"
							disabled={
								databaseType === "web-server" || databaseType === "libsql"
							}
						/>
						{backupType === "compose" && (
							<>
								<RhfSelect
									control={control}
									name="databaseType"
									label="Database type"
									options={COMPOSE_DATABASES}
								/>
								<ComposeServiceField
									control={control}
									name="metadata.serviceName"
									composeId={id}
									label="Service name"
									enabled={visible}
								/>
								{currentDatabaseType === "postgres" && (
									<RhfInput
										control={control}
										name="metadata.postgres.databaseUser"
										label="Database user"
									/>
								)}
								{(currentDatabaseType === "mariadb" ||
									currentDatabaseType === "mongo") && (
									<>
										<RhfInput
											control={control}
											name={`metadata.${currentDatabaseType}.databaseUser`}
											label="Database user"
										/>
										<RhfInput
											control={control}
											name={`metadata.${currentDatabaseType}.databasePassword`}
											label="Database password"
											type="password"
										/>
									</>
								)}
								{currentDatabaseType === "mysql" && (
									<RhfInput
										control={control}
										name="metadata.mysql.databaseRootPassword"
										label="Root password"
										type="password"
									/>
								)}
							</>
						)}
						{logs.length > 0 && (
							<VirtualLogList logs={logs} noTimestamp className="h-80" />
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
