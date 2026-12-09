import Button from "@cloudscape-design/components/button";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

interface Props {
	id: string;
	type: "application" | "compose";
}
export const RefreshToken = ({ id, type }: Props) => {
	const { mutateAsync } =
		type === "application"
			? api.application.refreshToken.useMutation()
			: api.compose.refreshToken.useMutation();
	const utils = api.useUtils();
	return (
		<DialogAction
			title="Regenerate the webhook token?"
			description="You can't undo this. The webhook URL changes and the current URL stops working."
			confirmLabel="Regenerate"
			onClick={async () => {
				await mutateAsync({ applicationId: id || "", composeId: id || "" })
					.then(() => {
						if (type === "application") {
							utils.application.one.invalidate({ applicationId: id });
						} else {
							utils.compose.one.invalidate({ composeId: id });
						}
						notify("success", { header: "Regenerated the webhook token" });
					})
					.catch(() => {
						notify("error", {
							header: "Couldn't regenerate the webhook token",
						});
					});
			}}
		>
			<Button variant="icon" iconName="refresh" ariaLabel="Regenerate token" />
		</DialogAction>
	);
};
