import Toggle from "@cloudscape-design/components/toggle";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

export const ToggleEnforceSSO = () => {
	const { data, refetch } = api.settings.getWebServerSettings.useQuery();
	const { mutateAsync, isPending } =
		api.settings.updateEnforceSSO.useMutation();

	return (
		<Toggle
			checked={!!data?.enforceSSO}
			disabled={isPending}
			description="Hides the email and password form so users must sign in through SSO."
			onChange={async ({ detail }) => {
				try {
					await mutateAsync({ enforceSSO: detail.checked });
					await refetch();
					notify("success", { header: "Enforce SSO updated" });
				} catch (err) {
					notify("error", {
						header: "Couldn't update Enforce SSO",
						content: err instanceof Error ? err.message : undefined,
					});
				}
			}}
		>
			Enforce SSO
		</Toggle>
	);
};
