import {
	EditServiceModal,
	type EditServiceModalProps,
} from "~/components/dashboard/shared/edit-service-modal";
import { api } from "~/utils/api";

interface Props extends EditServiceModalProps {
	mariadbId: string;
}

export const UpdateMariadb = ({ mariadbId, ...props }: Props) => {
	const utils = api.useUtils();
	const { mutateAsync } = api.mariadb.update.useMutation();
	const { data } = api.mariadb.one.useQuery(
		{ mariadbId },
		{ enabled: !!mariadbId },
	);

	return (
		<EditServiceModal
			{...props}
			label="MariaDB database"
			service={data}
			save={async (values) => {
				await mutateAsync({ ...values, mariadbId });
				await utils.mariadb.one.invalidate({ mariadbId });
			}}
		/>
	);
};
