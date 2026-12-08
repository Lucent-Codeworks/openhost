import {
	DatabaseDeploySettings,
	useDeployLogs,
} from "~/components/dashboard/database/deploy-settings";
import { api } from "~/utils/api";

interface Props {
	mongoId: string;
}

export const ShowGeneralMongo = ({ mongoId }: Props) => {
	const { data, refetch } = api.mongo.one.useQuery(
		{ mongoId },
		{ enabled: !!mongoId },
	);
	const reload = api.mongo.reload.useMutation();
	const start = api.mongo.start.useMutation();
	const stop = api.mongo.stop.useMutation();
	const deployLogs = useDeployLogs();
	api.mongo.deployWithLogs.useSubscription(
		{ mongoId },
		{
			enabled: deployLogs.active,
			onData: deployLogs.onData,
			onError: deployLogs.onError,
		},
	);

	return (
		<DatabaseDeploySettings
			engine="MongoDB"
			data={data}
			serviceId={mongoId}
			deployLogs={deployLogs}
			refetch={refetch}
			reload={() =>
				reload.mutateAsync({ mongoId, appName: data?.appName || "" })
			}
			start={() => start.mutateAsync({ mongoId })}
			stop={() => stop.mutateAsync({ mongoId })}
			isReloading={reload.isPending}
			isStarting={start.isPending}
			isStopping={stop.isPending}
		/>
	);
};
