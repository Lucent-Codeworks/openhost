import { ExternalCredentials } from "~/components/dashboard/database/credentials";
import { api } from "~/utils/api";

interface Props {
	mongoId: string;
}

export const ShowExternalMongoCredentials = ({ mongoId }: Props) => {
	const { data, refetch } = api.mongo.one.useQuery({ mongoId });
	const { mutateAsync } = api.mongo.saveExternalPort.useMutation();
	return (
		<ExternalCredentials
			serverId={data?.serverId}
			serverIp={data?.server?.ipAddress}
			ports={[
				{
					name: "externalPort",
					label: "External port",
					placeholder: "27017",
					saved: data?.externalPort,
					url: (host, port) =>
						`mongodb://${data?.databaseUser}:${data?.databasePassword}@${host}:${port}/?authSource=admin${data?.replicaSets ? "" : "&directConnection=true"}`,
				},
			]}
			onSave={async ({ externalPort }) => {
				await mutateAsync({ mongoId, externalPort: externalPort ?? null });
				await refetch();
			}}
		/>
	);
};
