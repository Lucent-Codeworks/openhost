import {
	DatabaseDeploySettings,
	useDeployLogs,
} from "~/components/dashboard/database/deploy-settings";
import { api } from "~/utils/api";

interface Props {
	mysqlId: string;
}

export const ShowGeneralMysql = ({ mysqlId }: Props) => {
	const { data, refetch } = api.mysql.one.useQuery(
		{ mysqlId },
		{ enabled: !!mysqlId },
	);
	const reload = api.mysql.reload.useMutation();
	const start = api.mysql.start.useMutation();
	const stop = api.mysql.stop.useMutation();
	const deployLogs = useDeployLogs();
	api.mysql.deployWithLogs.useSubscription(
		{ mysqlId },
		{
			enabled: deployLogs.active,
			onData: deployLogs.onData,
			onError: deployLogs.onError,
		},
	);

	return (
		<DatabaseDeploySettings
			engine="MySQL"
			data={data}
			serviceId={mysqlId}
			deployLogs={deployLogs}
			refetch={refetch}
			reload={() =>
				reload.mutateAsync({ mysqlId, appName: data?.appName || "" })
			}
			start={() => start.mutateAsync({ mysqlId })}
			stop={() => stop.mutateAsync({ mysqlId })}
			isReloading={reload.isPending}
			isStarting={start.isPending}
			isStopping={stop.isPending}
		/>
	);
};
