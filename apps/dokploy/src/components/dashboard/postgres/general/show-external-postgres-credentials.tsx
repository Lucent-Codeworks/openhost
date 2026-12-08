import { ExternalCredentials } from "~/components/dashboard/database/credentials";
import { api } from "~/utils/api";

interface Props {
	postgresId: string;
}

export const ShowExternalPostgresCredentials = ({ postgresId }: Props) => {
	const { data, refetch } = api.postgres.one.useQuery({ postgresId });
	const { mutateAsync } = api.postgres.saveExternalPort.useMutation();
	return (
		<ExternalCredentials
			serverId={data?.serverId}
			serverIp={data?.server?.ipAddress}
			ports={[
				{
					name: "externalPort",
					label: "External port",
					placeholder: "5432",
					saved: data?.externalPort,
					url: (host, port) =>
						`postgresql://${data?.databaseUser}:${data?.databasePassword}@${host}:${port}/${data?.databaseName}`,
				},
			]}
			onSave={async ({ externalPort }) => {
				await mutateAsync({ postgresId, externalPort: externalPort ?? null });
				await refetch();
			}}
		/>
	);
};
