import {
	CopyValue,
	InternalCredentials,
	SecretValue,
} from "~/components/dashboard/database/credentials";
import { api } from "~/utils/api";

interface Props {
	libsqlId: string;
}

export const ShowInternalLibsqlCredentials = ({ libsqlId }: Props) => {
	const { data } = api.libsql.one.useQuery({ libsqlId });
	const url = (port: number) =>
		data
			? `http://${data.databaseUser}:${data.databasePassword}@${data.appName}:${port}`
			: undefined;
	return (
		<InternalCredentials
			items={[
				{ label: "User", value: <CopyValue value={data?.databaseUser} /> },
				{
					label: "sqld node",
					value: data?.sqldNode === "replica" ? "Replica" : "Primary",
				},
				{
					label: "Password",
					value: <SecretValue value={data?.databasePassword} />,
				},
				{ label: "Internal port (container)", value: "8080" },
				{ label: "Internal gRPC port (container)", value: "5001" },
				{ label: "Internal admin port (container)", value: "5000" },
				{ label: "Internal host", value: <CopyValue value={data?.appName} /> },
				{
					label: "Namespaces",
					value: data?.enableNamespaces ? "Enabled" : "Disabled",
				},
				{
					label: "Internal connection URL",
					value: <SecretValue value={url(8080)} />,
				},
				{
					label: "Internal replication URL",
					value: <SecretValue value={url(5001)} />,
				},
			]}
		/>
	);
};
