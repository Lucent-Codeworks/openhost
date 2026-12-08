import {
	CopyValue,
	InternalCredentials,
	PasswordValue,
	SecretValue,
} from "~/components/dashboard/database/credentials";
import { api } from "~/utils/api";

interface Props {
	mariadbId: string;
}

export const ShowInternalMariadbCredentials = ({ mariadbId }: Props) => {
	const { data } = api.mariadb.one.useQuery({ mariadbId });
	const utils = api.useUtils();
	const { mutateAsync: changePassword } =
		api.mariadb.changePassword.useMutation();
	const refresh = () => utils.mariadb.one.invalidate({ mariadbId });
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
								changePassword({ mariadbId, password, type: "user" }).then(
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
								changePassword({ mariadbId, password, type: "root" }).then(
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
									? `mariadb://${data?.databaseUser}:${data?.databasePassword}@${data.appName}:3306/${data?.databaseName}`
									: undefined
							}
						/>
					),
				},
			]}
		/>
	);
};
