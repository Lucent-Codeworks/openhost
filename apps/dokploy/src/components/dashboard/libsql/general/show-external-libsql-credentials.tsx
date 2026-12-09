import { ExternalCredentials } from "~/components/dashboard/database/credentials";
import { api } from "~/utils/api";

interface Props {
	libsqlId: string;
}

export const ShowExternalLibsqlCredentials = ({ libsqlId }: Props) => {
	const { data, refetch } = api.libsql.one.useQuery({ libsqlId });
	const { mutateAsync } = api.libsql.saveExternalPorts.useMutation();
	const url = (host: string, port: number | string) =>
		`http://${data?.databaseUser}:${data?.databasePassword}@${host}:${port}`;
	const isReplica = data?.sqldNode === "replica";
	return (
		<ExternalCredentials
			serverId={data?.serverId}
			serverIp={data?.server?.ipAddress}
			ports={[
				{
					name: "externalPort",
					label: "External port",
					placeholder: "8080",
					saved: data?.externalPort,
					url,
				},
				{
					name: "externalAdminPort",
					label: "External admin port",
					placeholder: "5000",
					saved: data?.externalAdminPort,
				},
				// Replicas don't serve gRPC replication, so there's no port to expose.
				...(isReplica
					? []
					: [
							{
								name: "externalGRPCPort",
								label: "External gRPC port",
								placeholder: "5001",
								saved: data?.externalGRPCPort,
								urlLabel: "External gRPC URL",
								url,
							},
						]),
			]}
			onSave={async (ports) => {
				await mutateAsync({
					libsqlId,
					externalPort: ports.externalPort ?? null,
					externalAdminPort: ports.externalAdminPort ?? null,
					externalGRPCPort: isReplica ? null : (ports.externalGRPCPort ?? null),
				});
				await refetch();
			}}
		/>
	);
};
