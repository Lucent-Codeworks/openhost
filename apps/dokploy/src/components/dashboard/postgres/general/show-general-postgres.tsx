import {
	DatabaseDeploySettings,
	useDeployLogs,
} from "~/components/dashboard/database/deploy-settings";
import { api } from "~/utils/api";

interface Props {
	postgresId: string;
}

export const ShowGeneralPostgres = ({ postgresId }: Props) => {
	const { data, refetch } = api.postgres.one.useQuery(
		{ postgresId },
		{ enabled: !!postgresId },
	);
	const reload = api.postgres.reload.useMutation();
	const start = api.postgres.start.useMutation();
	const stop = api.postgres.stop.useMutation();
	const deployLogs = useDeployLogs();
	api.postgres.deployWithLogs.useSubscription(
		{ postgresId },
		{
			enabled: deployLogs.active,
			onData: deployLogs.onData,
			onError: deployLogs.onError,
		},
	);

	return (
		<DatabaseDeploySettings
			engine="PostgreSQL"
			data={data}
			serviceId={postgresId}
			deployLogs={deployLogs}
			refetch={refetch}
			reload={() =>
				reload.mutateAsync({ postgresId, appName: data?.appName || "" })
			}
			start={() => start.mutateAsync({ postgresId })}
			stop={() => stop.mutateAsync({ postgresId })}
			isReloading={reload.isPending}
			isStarting={start.isPending}
			isStopping={stop.isPending}
		/>
	);
};
