import {
	CopyValue,
	InternalCredentials,
	PasswordValue,
	SecretValue,
} from "~/components/dashboard/database/credentials";
import { api } from "~/utils/api";

interface Props {
	mongoId: string;
}

export const ShowInternalMongoCredentials = ({ mongoId }: Props) => {
	const { data } = api.mongo.one.useQuery({ mongoId });
	const utils = api.useUtils();
	const { mutateAsync: changePassword } =
		api.mongo.changePassword.useMutation();
	const refresh = () => utils.mongo.one.invalidate({ mongoId });
	return (
		<InternalCredentials
			items={[
				{ label: "User", value: <CopyValue value={data?.databaseUser} /> },
				{
					label: "Password",
					value: (
						<PasswordValue
							value={data?.databasePassword}
							onUpdate={(password) =>
								changePassword({ mongoId, password }).then(refresh)
							}
						/>
					),
				},
				{ label: "Internal port (container)", value: "27017" },
				{ label: "Internal host", value: <CopyValue value={data?.appName} /> },
				{
					label: "Internal connection URL",
					value: (
						<SecretValue
							value={
								data
									? `mongodb://${data?.databaseUser}:${data?.databasePassword}@${data.appName}:27017/?authSource=admin${data?.replicaSets ? "" : "&directConnection=true"}`
									: undefined
							}
						/>
					),
				},
			]}
		/>
	);
};
