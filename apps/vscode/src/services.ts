export type ServiceKind =
	| "application"
	| "compose"
	| "postgres"
	| "mysql"
	| "mariadb"
	| "mongo"
	| "redis"
	| "libsql";

export type ServiceStatus = "idle" | "running" | "done" | "error";

interface KindInfo {
	label: string;
	idKey: string;
	/** Key of the service list on an environment returned by project.all. */
	collection: string;
	statusKey: "applicationStatus" | "composeStatus";
	icon: string;
	hasDeployments: boolean;
}

export const KINDS: Record<ServiceKind, KindInfo> = {
	application: {
		label: "Application",
		idKey: "applicationId",
		collection: "applications",
		statusKey: "applicationStatus",
		icon: "package",
		hasDeployments: true,
	},
	compose: {
		label: "Compose",
		idKey: "composeId",
		collection: "compose",
		statusKey: "composeStatus",
		icon: "layers",
		hasDeployments: true,
	},
	postgres: {
		label: "PostgreSQL",
		idKey: "postgresId",
		collection: "postgres",
		statusKey: "applicationStatus",
		icon: "database",
		hasDeployments: false,
	},
	mysql: {
		label: "MySQL",
		idKey: "mysqlId",
		collection: "mysql",
		statusKey: "applicationStatus",
		icon: "database",
		hasDeployments: false,
	},
	mariadb: {
		label: "MariaDB",
		idKey: "mariadbId",
		collection: "mariadb",
		statusKey: "applicationStatus",
		icon: "database",
		hasDeployments: false,
	},
	mongo: {
		label: "MongoDB",
		idKey: "mongoId",
		collection: "mongo",
		statusKey: "applicationStatus",
		icon: "database",
		hasDeployments: false,
	},
	redis: {
		label: "Redis",
		idKey: "redisId",
		collection: "redis",
		statusKey: "applicationStatus",
		icon: "database",
		hasDeployments: false,
	},
	libsql: {
		label: "libSQL",
		idKey: "libsqlId",
		collection: "libsql",
		statusKey: "applicationStatus",
		icon: "database",
		hasDeployments: false,
	},
};

export const SERVICE_KINDS = Object.keys(KINDS) as ServiceKind[];

export interface ServiceRef {
	instanceId: string;
	projectId: string;
	environmentId: string;
	kind: ServiceKind;
	id: string;
	name: string;
	status: ServiceStatus | null;
	serverId: string | null;
}

/** Enough to deploy a service, for callers that only have its .env file's URI. */
export type ServiceTarget = Pick<
	ServiceRef,
	"instanceId" | "kind" | "id" | "name"
>;

export interface EnvironmentSummary {
	environmentId: string;
	name: string;
	isDefault: boolean;
	[collection: string]: unknown;
}

export interface ProjectSummary {
	projectId: string;
	name: string;
	description: string | null;
	environments: EnvironmentSummary[];
}

export interface ServerSummary {
	serverId: string;
	name: string;
	ipAddress: string;
	serverStatus?: string;
	totalSum?: number;
}

export interface Deployment {
	deploymentId: string;
	title: string;
	description: string | null;
	status: "running" | "done" | "error" | "cancelled" | null;
	logPath: string;
	serverId: string | null;
	createdAt: string;
	finishedAt: string | null;
	errorMessage: string | null;
}

export const servicesIn = (
	instanceId: string,
	projectId: string,
	env: EnvironmentSummary,
): ServiceRef[] =>
	SERVICE_KINDS.flatMap((kind) => {
		const info = KINDS[kind];
		const rows = (env[info.collection] ?? []) as Record<string, unknown>[];
		return rows.map((row) => ({
			instanceId,
			projectId,
			environmentId: env.environmentId,
			kind,
			id: row[info.idKey] as string,
			name: row.name as string,
			status: (row[info.statusKey] as ServiceStatus | null) ?? null,
			serverId: (row.serverId as string | null) ?? null,
		}));
	}).sort((a, b) => a.name.localeCompare(b.name));

export const idInput = (s: Pick<ServiceRef, "kind" | "id">) => ({
	[KINDS[s.kind].idKey]: s.id,
});

export const consolePath = (s: ServiceRef) =>
	`/dashboard/project/${s.projectId}/environment/${s.environmentId}/services/${s.kind}/${s.id}`;

export const STATUS_LABEL: Record<ServiceStatus, string> = {
	idle: "Not deployed",
	running: "Deploying",
	done: "Deployed",
	error: "Failed",
};
