import {
	EditServiceModal,
	type EditServiceModalProps,
} from "~/components/dashboard/shared/edit-service-modal";
import { api } from "~/utils/api";

interface Props extends EditServiceModalProps {
	mysqlId: string;
}

export const UpdateMysql = ({ mysqlId, ...props }: Props) => {
	const utils = api.useUtils();
	const { mutateAsync } = api.mysql.update.useMutation();
	const { data } = api.mysql.one.useQuery({ mysqlId }, { enabled: !!mysqlId });

	return (
		<EditServiceModal
			{...props}
			label="MySQL database"
			service={data}
			save={async (values) => {
				await mutateAsync({ ...values, mysqlId });
				await utils.mysql.one.invalidate({ mysqlId });
			}}
		/>
	);
};
