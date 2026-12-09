import Link from "@cloudscape-design/components/link";
import Toggle from "@cloudscape-design/components/toggle";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

interface Props {
	serverId?: string;
}

export const ToggleDockerCleanup = ({ serverId }: Props) => {
	const { data, refetch } = api.settings.getWebServerSettings.useQuery(
		undefined,
		{ enabled: !serverId },
	);
	const { data: server, refetch: refetchServer } = api.server.one.useQuery(
		{ serverId: serverId || "" },
		{ enabled: !!serverId },
	);
	const { mutateAsync, isPending } =
		api.settings.updateDockerCleanup.useMutation();

	const enabled = serverId
		? server?.enableDockerCleanup
		: data?.enableDockerCleanup;

	return (
		<Toggle
			checked={!!enabled}
			disabled={isPending}
			description={
				<>
					Prunes stopped containers, unused images and build cache daily. This
					can remove images for on-demand compose services such as backup
					runners or cron jobs; for finer control use{" "}
					<Link
						external
						variant="primary"
						fontSize="inherit"
						href="https://docs.dokploy.com/docs/core/schedule-jobs#example-1-automatic-docker-cleanup"
					>
						schedule jobs
					</Link>
					.
				</>
			}
			onChange={async ({ detail }) => {
				try {
					await mutateAsync(
						serverId
							? { enableDockerCleanup: detail.checked, serverId }
							: { enableDockerCleanup: detail.checked },
					);
					await (serverId ? refetchServer() : refetch());
					notify("success", { header: "Docker cleanup updated" });
				} catch {
					notify("error", { header: "Couldn't update Docker cleanup" });
				}
			}}
		>
			Daily Docker cleanup
		</Toggle>
	);
};
