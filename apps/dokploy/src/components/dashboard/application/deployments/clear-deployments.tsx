import Button from "@cloudscape-design/components/button";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

interface Props {
	id: string;
	type: "application" | "compose";
}

export const ClearDeployments = ({ id, type }: Props) => {
	const utils = api.useUtils();
	const { mutateAsync, isPending } =
		type === "application"
			? api.application.clearDeployments.useMutation()
			: api.compose.clearDeployments.useMutation();

	return (
		<DialogAction
			title="Clear old deployments?"
			description="This deletes every old deployment record and its logs, keeping only the active deployment (the most recent successful one)."
			confirmLabel="Clear deployments"
			onClick={async () => {
				await mutateAsync({ applicationId: id || "", composeId: id || "" })
					.then(async () => {
						notify("success", { header: "Cleared old deployments" });
						await utils.deployment.allByType.invalidate({ id, type });
					})
					.catch((err) => {
						notify("error", {
							header: "Couldn't clear the deployments",
							content: err.message,
						});
					});
			}}
		>
			<Button iconName="remove" loading={isPending}>
				Clear deployments
			</Button>
		</DialogAction>
	);
};
