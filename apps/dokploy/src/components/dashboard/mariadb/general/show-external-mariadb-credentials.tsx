import { ExternalCredentials } from "~/components/dashboard/database/credentials";
import { api } from "~/utils/api";

interface Props {
	mariadbId: string;
}

export const ShowExternalMariadbCredentials = ({ mariadbId }: Props) => {
	const { data, refetch } = api.mariadb.one.useQuery({ mariadbId });
	const { mutateAsync } = api.mariadb.saveExternalPort.useMutation();
	return (
		<ExternalCredentials
			serverId={data?.serverId}
			serverIp={data?.server?.ipAddress}
			ports={[
				{
					name: "externalPort",
					label: "External port",
					placeholder: "3306",
					saved: data?.externalPort,
					url: (host, port) =>
						`mariadb://${data?.databaseUser}:${data?.databasePassword}@${host}:${port}/${data?.databaseName}`,
				},
			]}
			onSave={async ({ externalPort }) => {
				await mutateAsync({ mariadbId, externalPort: externalPort ?? null });
				await refetch();
			}}
		/>
	);
};
