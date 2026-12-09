import {
	EditServiceModal,
	type EditServiceModalProps,
} from "~/components/dashboard/shared/edit-service-modal";
import { api } from "~/utils/api";

interface Props extends EditServiceModalProps {
	mongoId: string;
}

export const UpdateMongo = ({ mongoId, ...props }: Props) => {
	const utils = api.useUtils();
	const { mutateAsync } = api.mongo.update.useMutation();
	const { data } = api.mongo.one.useQuery({ mongoId }, { enabled: !!mongoId });

	return (
		<EditServiceModal
			{...props}
			label="MongoDB database"
			service={data}
			save={async (values) => {
				await mutateAsync({ ...values, mongoId });
				await utils.mongo.one.invalidate({ mongoId });
			}}
		/>
	);
};
