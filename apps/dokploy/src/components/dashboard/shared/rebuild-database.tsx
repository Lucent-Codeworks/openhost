import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

interface Props {
	id: string;
	type: "libsql" | "mariadb" | "mongo" | "mysql" | "postgres" | "redis";
}

export const RebuildDatabase = ({ id, type }: Props) => {
	const utils = api.useUtils();

	const mutationMap = {
		libsql: () => api.libsql.rebuild.useMutation(),
		mariadb: () => api.mariadb.rebuild.useMutation(),
		mongo: () => api.mongo.rebuild.useMutation(),
		mysql: () => api.mysql.rebuild.useMutation(),
		postgres: () => api.postgres.rebuild.useMutation(),
		redis: () => api.redis.rebuild.useMutation(),
	};

	const { mutateAsync, isPending } = mutationMap[type]();

	const handleRebuild = async () => {
		try {
			await mutateAsync({
				libsqlId: type === "libsql" ? id : "",
				mariadbId: type === "mariadb" ? id : "",
				mongoId: type === "mongo" ? id : "",
				mysqlId: type === "mysql" ? id : "",
				postgresId: type === "postgres" ? id : "",
				redisId: type === "redis" ? id : "",
			});
			notify("success", { header: "Database rebuilt" });
			await utils.invalidate();
		} catch (error) {
			notify("error", {
				header: "Couldn't rebuild the database",
				content: error instanceof Error ? error.message : "Unknown error",
			});
		}
	};

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Actions here permanently remove data."
				>
					Danger zone
				</Header>
			}
		>
			<div className="flex flex-wrap items-center justify-between gap-4">
				<SpaceBetween size="xxs">
					<Box variant="h3">Rebuild database</Box>
					<Box variant="p" color="text-body-secondary">
						Resets the database to its initial state. All data, tables and
						configuration are removed.
					</Box>
				</SpaceBetween>
				<DialogAction
					title="Rebuild database?"
					confirmLabel="Rebuild database"
					description="This stops the service, deletes all existing data and volumes, resets it to the default configuration and restarts it with a clean state. You can't undo this action."
					onClick={handleRebuild}
				>
					<Button loading={isPending}>Rebuild database</Button>
				</DialogAction>
			</div>
		</Container>
	);
};
