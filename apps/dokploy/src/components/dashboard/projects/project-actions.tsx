import type { RouterOutputs } from "~/utils/api";

export type ProjectListItem = RouterOutputs["project"]["all"][number];

export const countProjectServices = (project: ProjectListItem) =>
	project.environments.reduce(
		(total, env) =>
			total +
			env.applications.length +
			env.compose.length +
			env.libsql.length +
			env.mariadb.length +
			env.mongo.length +
			env.mysql.length +
			env.postgres.length +
			env.redis.length,
		0,
	);
