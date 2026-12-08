import {
	DatabaseDeploySettings,
	useDeployLogs,
} from "~/components/dashboard/database/deploy-settings";
import { api } from "~/utils/api";

interface Props {
	mariadbId: string;
}

export const ShowGeneralMariadb = ({ mariadbId }: Props) => {
	const { data, refetch } = api.mariadb.one.useQuery(
		{ mariadbId },
		{ enabled: !!mariadbId },
	);
	const reload = api.mariadb.reload.useMutation();
	const start = api.mariadb.start.useMutation();
	const stop = api.mariadb.stop.useMutation();
	const deployLogs = useDeployLogs();
	api.mariadb.deployWithLogs.useSubscription(
		{ mariadbId },
		{
			enabled: deployLogs.active,
			onData: deployLogs.onData,
			onError: deployLogs.onError,
		},
	);

	return (
		<DatabaseDeploySettings
			engine="MariaDB"
			data={data}
			serviceId={mariadbId}
			deployLogs={deployLogs}
			refetch={refetch}
			reload={() =>
				reload.mutateAsync({ mariadbId, appName: data?.appName || "" })
			}
			start={() => start.mutateAsync({ mariadbId })}
			stop={() => stop.mutateAsync({ mariadbId })}
			isReloading={reload.isPending}
			isStarting={start.isPending}
			isStopping={stop.isPending}
		/>
	);
};
