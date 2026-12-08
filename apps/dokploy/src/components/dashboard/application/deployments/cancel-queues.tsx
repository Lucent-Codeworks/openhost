import Button from "@cloudscape-design/components/button";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

interface Props {
	id: string;
	type: "application" | "compose";
}

export const CancelQueues = ({ id, type }: Props) => {
	const { mutateAsync, isPending } =
		type === "application"
			? api.application.cleanQueues.useMutation()
			: api.compose.cleanQueues.useMutation();
	const { data: isCloud } = api.settings.isCloud.useQuery();

	if (isCloud) {
		return null;
	}

	return (
		<DialogAction
			title="Cancel queued deployments?"
			description="All deployments waiting in the queue will be cancelled."
			confirmLabel="Cancel queued deployments"
			onClick={async () => {
				await mutateAsync({ applicationId: id || "", composeId: id || "" })
					.then(() => {
						notify("success", { header: "Cancelling queued deployments" });
					})
					.catch((err) => {
						notify("error", {
							header: "Couldn't cancel the queued deployments",
							content: err.message,
						});
					});
			}}
		>
			<Button iconName="close" loading={isPending}>
				Cancel queues
			</Button>
		</DialogAction>
	);
};
