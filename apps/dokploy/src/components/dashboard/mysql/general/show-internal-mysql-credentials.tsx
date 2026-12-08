import {
	CopyValue,
	InternalCredentials,
	PasswordValue,
	SecretValue,
} from "~/components/dashboard/database/credentials";
import { api } from "~/utils/api";

interface Props {
	mysqlId: string;
}

export const ShowInternalMysqlCredentials = ({ mysqlId }: Props) => {
	const { data } = api.mysql.one.useQuery({ mysqlId });
	const utils = api.useUtils();
	const { mutateAsync: changePassword } =
		api.mysql.changePassword.useMutation();
	const refresh = () => utils.mysql.one.invalidate({ mysqlId });
	return (
		<InternalCredentials
			items={[
				{ label: "User", value: <CopyValue value={data?.databaseUser} /> },
				{
					label: "Database name",
					value: <CopyValue value={data?.databaseName} />,
				},
				{
					label: "Password",
					value: (
						<PasswordValue
							value={data?.databasePassword}
							onUpdate={(password) =>
								changePassword({ mysqlId, password, type: "user" }).then(
									refresh,
								)
							}
						/>
					),
				},
				{
					label: "Root password",
					value: (
						<PasswordValue
							label="Root password"
							value={data?.databaseRootPassword}
							onUpdate={(password) =>
								changePassword({ mysqlId, password, type: "root" }).then(
									refresh,
								)
							}
						/>
					),
				},
				{ label: "Internal port (container)", value: "3306" },
				{ label: "Internal host", value: <CopyValue value={data?.appName} /> },
				{
					label: "Internal connection URL",
					value: (
						<SecretValue
							value={
								data
									? `mysql://${data?.databaseUser}:${data?.databasePassword}@${data.appName}:3306/${data?.databaseName}`
									: undefined
							}
						/>
					),
				},
			]}
		/>
	);
};
