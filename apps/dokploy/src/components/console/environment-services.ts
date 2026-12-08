import type { ServiceType } from "@dokploy/server/db/schema";
import type { RouterOutputs } from "~/utils/api";

type EnvironmentDetails = RouterOutputs["environment"]["one"];

export type ServiceItem = {
	id: string;
	name: string;
	type: ServiceType;
	icon: string | null;
};

type NamedService = {
	name: string;
	icon?: string | null;
};

type EnvironmentServiceCollections = {
	applications: (NamedService & { applicationId: string })[];
	compose: (NamedService & { composeId: string })[];
	postgres: (NamedService & { postgresId: string })[];
	mysql: (NamedService & { mysqlId: string })[];
	mariadb: (NamedService & { mariadbId: string })[];
	redis: (NamedService & { redisId: string })[];
	mongo: (NamedService & { mongoId: string })[];
	libsql: (NamedService & { libsqlId: string })[];
};

export const SERVICE_QUERY_KEYS = [
	"applicationId",
	"composeId",
	"postgresId",
	"mysqlId",
	"mariadbId",
	"redisId",
	"mongoId",
	"libsqlId",
] as const;

const mapServices = <T extends NamedService>(
	items: readonly T[],
	getId: (item: T) => string,
	type: ServiceType,
): ServiceItem[] =>
	items.map((item) => ({
		id: getId(item),
		name: item.name,
		type,
		icon: item.icon ?? null,
	}));

export const extractServicesFromEnvironment = (
	environment: EnvironmentDetails | null | undefined,
): ServiceItem[] => {
	if (!environment) return [];

	const servicesByType =
		environment as unknown as EnvironmentServiceCollections;

	return [
		...mapServices(
			servicesByType.applications,
			(item) => item.applicationId,
			"application",
		),
		...mapServices(servicesByType.compose, (item) => item.composeId, "compose"),
		...mapServices(
			servicesByType.postgres,
			(item) => item.postgresId,
			"postgres",
		),
		...mapServices(servicesByType.mysql, (item) => item.mysqlId, "mysql"),
		...mapServices(servicesByType.mariadb, (item) => item.mariadbId, "mariadb"),
		...mapServices(servicesByType.redis, (item) => item.redisId, "redis"),
		...mapServices(servicesByType.mongo, (item) => item.mongoId, "mongo"),
		...mapServices(servicesByType.libsql, (item) => item.libsqlId, "libsql"),
	];
};
