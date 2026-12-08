import {
	DatabaseDeploySettings,
	useDeployLogs,
} from "~/components/dashboard/database/deploy-settings";
import { api } from "~/utils/api";

interface Props {
	libsqlId: string;
}

export const ShowGeneralLibsql = ({ libsqlId }: Props) => {
	const { data, refetch } = api.libsql.one.useQuery(
		{ libsqlId },
		{ enabled: !!libsqlId },
	);
	const reload = api.libsql.reload.useMutation();
	const start = api.libsql.start.useMutation();
	const stop = api.libsql.stop.useMutation();
	const deployLogs = useDeployLogs();
	api.libsql.deployWithLogs.useSubscription(
		{ libsqlId },
		{
			enabled: deployLogs.active,
			onData: deployLogs.onData,
			onError: deployLogs.onError,
		},
	);

	return (
		<DatabaseDeploySettings
			engine="libSQL"
			data={data}
			serviceId={libsqlId}
			deployLogs={deployLogs}
			refetch={refetch}
			reload={() =>
				reload.mutateAsync({ libsqlId, appName: data?.appName || "" })
			}
			start={() => start.mutateAsync({ libsqlId })}
			stop={() => stop.mutateAsync({ libsqlId })}
			isReloading={reload.isPending}
			isStarting={start.isPending}
			isStopping={stop.isPending}
		/>
	);
};
