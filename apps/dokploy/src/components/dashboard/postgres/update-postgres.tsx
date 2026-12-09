import {
	EditServiceModal,
	type EditServiceModalProps,
} from "~/components/dashboard/shared/edit-service-modal";
import { api } from "~/utils/api";

interface Props extends EditServiceModalProps {
	postgresId: string;
}

export const UpdatePostgres = ({ postgresId, ...props }: Props) => {
	const utils = api.useUtils();
	const { mutateAsync } = api.postgres.update.useMutation();
	const { data } = api.postgres.one.useQuery(
		{ postgresId },
		{ enabled: !!postgresId },
	);

	return (
		<EditServiceModal
			{...props}
			label="PostgreSQL database"
			service={data}
			save={async (values) => {
				await mutateAsync({ ...values, postgresId });
				await utils.postgres.one.invalidate({ postgresId });
			}}
		/>
	);
};
