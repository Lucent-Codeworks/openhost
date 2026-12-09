import { ExternalCredentials } from "~/components/dashboard/database/credentials";
import { api } from "~/utils/api";

interface Props {
	redisId: string;
}

export const ShowExternalRedisCredentials = ({ redisId }: Props) => {
	const { data, refetch } = api.redis.one.useQuery({ redisId });
	const { mutateAsync } = api.redis.saveExternalPort.useMutation();
	return (
		<ExternalCredentials
			serverId={data?.serverId}
			serverIp={data?.server?.ipAddress}
			ports={[
				{
					name: "externalPort",
					label: "External port",
					placeholder: "6379",
					saved: data?.externalPort,
					url: (host, port) =>
						`redis://default:${data?.databasePassword}@${host}:${port}`,
				},
			]}
			onSave={async ({ externalPort }) => {
				await mutateAsync({ redisId, externalPort: externalPort ?? null });
				await refetch();
			}}
		/>
	);
};
