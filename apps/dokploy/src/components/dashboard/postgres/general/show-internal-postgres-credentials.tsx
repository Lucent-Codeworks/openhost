import {
	CopyValue,
	InternalCredentials,
	PasswordValue,
	SecretValue,
} from "~/components/dashboard/database/credentials";
import { api } from "~/utils/api";

interface Props {
	postgresId: string;
}

export const ShowInternalPostgresCredentials = ({ postgresId }: Props) => {
	const { data } = api.postgres.one.useQuery({ postgresId });
	const utils = api.useUtils();
	const { mutateAsync: changePassword } =
		api.postgres.changePassword.useMutation();
	const refresh = () => utils.postgres.one.invalidate({ postgresId });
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
								changePassword({ postgresId, password }).then(refresh)
							}
						/>
					),
				},
				{ label: "Internal port (container)", value: "5432" },
				{ label: "Internal host", value: <CopyValue value={data?.appName} /> },
				{
					label: "Internal connection URL",
					value: (
						<SecretValue
							value={
								data
									? `postgresql://${data?.databaseUser}:${data?.databasePassword}@${data.appName}:5432/${data?.databaseName}`
									: undefined
							}
						/>
					),
				},
			]}
		/>
	);
};
