import Button from "@cloudscape-design/components/button";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { api, type RouterOutputs } from "~/utils/api";

type ServerService = RouterOutputs["server"]["getServices"][number];

const serviceTypeLabel: Record<string, string> = {
	application: "Application",
	compose: "Compose",
	postgres: "Postgres",
	mysql: "MySQL",
	mariadb: "MariaDB",
	mongo: "MongoDB",
	redis: "Redis",
	libsql: "LibSQL",
};

export const useServerServices = (serverId: string, enabled: boolean) => {
	const [deletingId, setDeletingId] = useState<string | null>(null);
	const utils = api.useUtils();

	const {
		data: services,
		isLoading,
		refetch,
	} = api.server.getServices.useQuery({ serverId }, { enabled });

	const { mutateAsync: deleteApplication } =
		api.application.delete.useMutation();
	const { mutateAsync: deleteCompose } = api.compose.delete.useMutation();
	const { mutateAsync: deletePostgres } = api.postgres.remove.useMutation();
	const { mutateAsync: deleteMysql } = api.mysql.remove.useMutation();
	const { mutateAsync: deleteMariadb } = api.mariadb.remove.useMutation();
	const { mutateAsync: deleteMongo } = api.mongo.remove.useMutation();
	const { mutateAsync: deleteRedis } = api.redis.remove.useMutation();
	const { mutateAsync: deleteLibsql } = api.libsql.remove.useMutation();

	const deleteService = async (service: ServerService) => {
		setDeletingId(service.id);
		try {
			switch (service.type) {
				case "application":
					await deleteApplication({ applicationId: service.id });
					break;
				case "compose":
					await deleteCompose({
						composeId: service.id,
						deleteVolumes: false,
					});
					break;
				case "postgres":
					await deletePostgres({ postgresId: service.id });
					break;
				case "mysql":
					await deleteMysql({ mysqlId: service.id });
					break;
				case "mariadb":
					await deleteMariadb({ mariadbId: service.id });
					break;
				case "mongo":
					await deleteMongo({ mongoId: service.id });
					break;
				case "redis":
					await deleteRedis({ redisId: service.id });
					break;
				case "libsql":
					await deleteLibsql({ libsqlId: service.id });
					break;
			}
			notify("success", { header: `Deleted ${service.name}` });
			await refetch();
			utils.server.all.invalidate();
		} catch (error) {
			notify("error", {
				header: `Couldn't delete ${service.name}`,
				content: (error as Error).message,
			});
		} finally {
			setDeletingId(null);
		}
	};

	return { services, isLoading, deletingId, deleteService };
};

const serviceKey = (s: ServerService) => `${s.type}-${s.id}`;

export const ServerServicesList = ({
	services,
	deletingId,
	onDelete,
}: {
	services: ServerService[];
	deletingId: string | null;
	onDelete: (service: ServerService) => Promise<void>;
}) => {
	const [confirming, setConfirming] = useState<string | null>(null);

	return (
		<Table
			variant="embedded"
			items={services}
			trackBy={serviceKey}
			columnDefinitions={[
				{
					id: "name",
					header: "Service",
					cell: (s) => (
						<Link href={s.url} external>
							{s.name}
						</Link>
					),
				},
				{
					id: "type",
					header: "Type",
					cell: (s) => serviceTypeLabel[s.type] ?? s.type,
				},
				{
					id: "actions",
					header: "Actions",
					cell: (s) =>
						confirming === serviceKey(s) ? (
							<SpaceBetween direction="horizontal" size="xxs">
								<Button
									variant="inline-link"
									loading={deletingId === s.id}
									onClick={async () => {
										await onDelete(s);
										setConfirming(null);
									}}
								>
									Confirm delete
								</Button>
								<Button
									variant="inline-link"
									disabled={deletingId === s.id}
									onClick={() => setConfirming(null)}
								>
									Cancel
								</Button>
							</SpaceBetween>
						) : (
							<Button
								variant="inline-link"
								disabled={!!deletingId}
								onClick={() => setConfirming(serviceKey(s))}
							>
								Delete
							</Button>
						),
				},
			]}
		/>
	);
};
