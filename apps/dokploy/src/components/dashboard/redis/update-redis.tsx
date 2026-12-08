import {
	EditServiceModal,
	type EditServiceModalProps,
} from "~/components/dashboard/shared/edit-service-modal";
import { api } from "~/utils/api";

interface Props extends EditServiceModalProps {
	redisId: string;
}

export const UpdateRedis = ({ redisId, ...props }: Props) => {
	const utils = api.useUtils();
	const { mutateAsync } = api.redis.update.useMutation();
	const { data } = api.redis.one.useQuery({ redisId }, { enabled: !!redisId });

	return (
		<EditServiceModal
			{...props}
			label="Redis database"
			service={data}
			save={async (values) => {
				await mutateAsync({ ...values, redisId });
				await utils.redis.one.invalidate({ redisId });
			}}
		/>
	);
};
