import {
	EditServiceModal,
	type EditServiceModalProps,
} from "~/components/dashboard/shared/edit-service-modal";
import { api } from "~/utils/api";

interface Props extends EditServiceModalProps {
	libsqlId: string;
}

export const UpdateLibsql = ({ libsqlId, ...props }: Props) => {
	const utils = api.useUtils();
	const { mutateAsync } = api.libsql.update.useMutation();
	const { data } = api.libsql.one.useQuery(
		{ libsqlId },
		{ enabled: !!libsqlId },
	);

	return (
		<EditServiceModal
			{...props}
			label="libSQL database"
			service={data}
			save={async (values) => {
				await mutateAsync({ ...values, libsqlId });
				await utils.libsql.one.invalidate({ libsqlId });
			}}
		/>
	);
};
