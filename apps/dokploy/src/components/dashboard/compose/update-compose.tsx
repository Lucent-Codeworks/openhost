import {
	EditServiceModal,
	type EditServiceModalProps,
} from "~/components/dashboard/shared/edit-service-modal";
import { api } from "~/utils/api";

interface Props extends EditServiceModalProps {
	composeId: string;
}

export const UpdateCompose = ({ composeId, ...props }: Props) => {
	const utils = api.useUtils();
	const { mutateAsync } = api.compose.update.useMutation();
	const { data } = api.compose.one.useQuery(
		{ composeId },
		{ enabled: !!composeId },
	);

	return (
		<EditServiceModal
			{...props}
			label="compose service"
			service={data}
			save={async (values) => {
				await mutateAsync({ ...values, composeId });
				await utils.compose.one.invalidate({ composeId });
			}}
		/>
	);
};
