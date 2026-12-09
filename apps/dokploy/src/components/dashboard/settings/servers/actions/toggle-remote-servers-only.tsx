import Toggle from "@cloudscape-design/components/toggle";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

export const ToggleRemoteServersOnly = () => {
	const { data, refetch } = api.settings.getWebServerSettings.useQuery();
	const { mutateAsync, isPending } =
		api.settings.updateRemoteServersOnly.useMutation();

	return (
		<Toggle
			checked={!!data?.remoteServersOnly}
			disabled={isPending}
			description="Every application, database and compose service must deploy to a remote server, not the openhost host."
			onChange={async ({ detail }) => {
				try {
					await mutateAsync({ remoteServersOnly: detail.checked });
					await refetch();
					notify("success", { header: "Remote servers only updated" });
				} catch {
					notify("error", { header: "Couldn't update remote servers only" });
				}
			}}
		>
			Remote servers only
		</Toggle>
	);
};
