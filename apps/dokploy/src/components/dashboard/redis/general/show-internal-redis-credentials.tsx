import {
	CopyValue,
	InternalCredentials,
	PasswordValue,
	SecretValue,
} from "~/components/dashboard/database/credentials";
import { api } from "~/utils/api";

interface Props {
	redisId: string;
}

export const ShowInternalRedisCredentials = ({ redisId }: Props) => {
	const { data } = api.redis.one.useQuery({ redisId });
	const utils = api.useUtils();
	const { mutateAsync: changePassword } =
		api.redis.changePassword.useMutation();
	const refresh = () => utils.redis.one.invalidate({ redisId });
	return (
		<InternalCredentials
			items={[
				{ label: "User", value: <CopyValue value={"default"} /> },
				{
					label: "Password",
					value: (
						<PasswordValue
							value={data?.databasePassword}
							onUpdate={(password) =>
								changePassword({ redisId, password }).then(refresh)
							}
						/>
					),
				},
				{ label: "Internal port (container)", value: "6379" },
				{ label: "Internal host", value: <CopyValue value={data?.appName} /> },
				{
					label: "Internal connection URL",
					value: (
						<SecretValue
							value={
								data
									? `redis://default:${data?.databasePassword}@${data.appName}:6379`
									: undefined
							}
						/>
					),
				},
			]}
		/>
	);
};
