import type { ServiceType } from "@dokploy/server/db/schema";
import { linkOptions } from "@tanstack/react-router";

const base =
	"/dashboard/project/$projectId/environment/$environmentId/services";

export const serviceLink = (
	projectId: string,
	environmentId: string,
	service: { id: string; type: ServiceType },
) => {
	const params = { projectId, environmentId };
	switch (service.type) {
		case "application":
			return linkOptions({
				to: `${base}/application/$applicationId`,
				params: { ...params, applicationId: service.id },
			});
		case "compose":
			return linkOptions({
				to: `${base}/compose/$composeId`,
				params: { ...params, composeId: service.id },
			});
		case "postgres":
			return linkOptions({
				to: `${base}/postgres/$postgresId`,
				params: { ...params, postgresId: service.id },
			});
		case "mysql":
			return linkOptions({
				to: `${base}/mysql/$mysqlId`,
				params: { ...params, mysqlId: service.id },
			});
		case "mariadb":
			return linkOptions({
				to: `${base}/mariadb/$mariadbId`,
				params: { ...params, mariadbId: service.id },
			});
		case "mongo":
			return linkOptions({
				to: `${base}/mongo/$mongoId`,
				params: { ...params, mongoId: service.id },
			});
		case "redis":
			return linkOptions({
				to: `${base}/redis/$redisId`,
				params: { ...params, redisId: service.id },
			});
		case "libsql":
			return linkOptions({
				to: `${base}/libsql/$libsqlId`,
				params: { ...params, libsqlId: service.id },
			});
	}
};

export const serviceHref = (
	projectId: string,
	environmentId: string,
	service: { id: string; type: ServiceType },
) =>
	`/dashboard/project/${projectId}/environment/${environmentId}/services/${service.type}/${service.id}`;
