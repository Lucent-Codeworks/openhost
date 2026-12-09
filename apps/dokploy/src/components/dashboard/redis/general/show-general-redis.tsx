import {
	DatabaseDeploySettings,
	useDeployLogs,
} from "~/components/dashboard/database/deploy-settings";
import { api } from "~/utils/api";

interface Props {
	redisId: string;
}

export const ShowGeneralRedis = ({ redisId }: Props) => {
	const { data, refetch } = api.redis.one.useQuery(
		{ redisId },
		{ enabled: !!redisId },
	);
	const reload = api.redis.reload.useMutation();
	const start = api.redis.start.useMutation();
	const stop = api.redis.stop.useMutation();
	const deployLogs = useDeployLogs();
	api.redis.deployWithLogs.useSubscription(
		{ redisId },
		{
			enabled: deployLogs.active,
			onData: deployLogs.onData,
			onError: deployLogs.onError,
		},
	);

	return (
		<DatabaseDeploySettings
			engine="Redis"
			data={data}
			serviceId={redisId}
			deployLogs={deployLogs}
			refetch={refetch}
			reload={() =>
				reload.mutateAsync({ redisId, appName: data?.appName || "" })
			}
			start={() => start.mutateAsync({ redisId })}
			stop={() => stop.mutateAsync({ redisId })}
			isReloading={reload.isPending}
			isStarting={start.isPending}
			isStopping={stop.isPending}
		/>
	);
};
