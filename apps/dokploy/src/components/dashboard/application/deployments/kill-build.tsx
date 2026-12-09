import Button from "@cloudscape-design/components/button";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

interface Props {
	id: string;
	type: "application" | "compose";
}

export const KillBuild = ({ id, type }: Props) => {
	const { mutateAsync, isPending } =
		type === "application"
			? api.application.killBuild.useMutation()
			: api.compose.killBuild.useMutation();

	return (
		<DialogAction
			title="Kill the build?"
			description="The running build process will be stopped."
			confirmLabel="Kill build"
			onClick={async () => {
				await mutateAsync({ applicationId: id || "", composeId: id || "" })
					.then(() => {
						notify("success", { header: "Killed the build" });
					})
					.catch((err) => {
						notify("error", {
							header: "Couldn't kill the build",
							content: err.message,
						});
					});
			}}
		>
			<Button iconName="status-stopped" loading={isPending}>
				Kill build
			</Button>
		</DialogAction>
	);
};
