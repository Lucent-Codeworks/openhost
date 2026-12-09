import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

interface Props {
	serverId?: string;
}

export const ShowStorageActions = ({ serverId }: Props) => {
	const cleanAll = api.settings.cleanAll.useMutation();
	const cleanDockerBuilder = api.settings.cleanDockerBuilder.useMutation();
	const cleanMonitoring = api.settings.cleanMonitoring.useMutation();
	const cleanUnusedImages = api.settings.cleanUnusedImages.useMutation();
	const cleanUnusedVolumes = api.settings.cleanUnusedVolumes.useMutation();
	const cleanStoppedContainers =
		api.settings.cleanStoppedContainers.useMutation();
	const cleanPatchRepos = api.patch.cleanPatchRepos.useMutation();

	const busy =
		cleanAll.isPending ||
		cleanDockerBuilder.isPending ||
		cleanUnusedImages.isPending ||
		cleanUnusedVolumes.isPending ||
		cleanStoppedContainers.isPending ||
		cleanPatchRepos.isPending;

	const run = async (
		action: () => Promise<unknown>,
		success: string,
		failure: string,
	) => {
		try {
			await action();
			notify("success", { header: success });
		} catch {
			notify("error", { header: failure });
		}
	};

	const actions: Record<string, () => Promise<void>> = {
		images: () =>
			run(
				() => cleanUnusedImages.mutateAsync({ serverId }),
				"Cleaned unused images",
				"Couldn't clean unused images",
			),
		volumes: () =>
			run(
				() => cleanUnusedVolumes.mutateAsync({ serverId }),
				"Cleaned unused volumes",
				"Couldn't clean unused volumes",
			),
		containers: () =>
			run(
				() => cleanStoppedContainers.mutateAsync({ serverId }),
				"Cleaned stopped containers",
				"Couldn't clean stopped containers",
			),
		patches: () =>
			run(
				() => cleanPatchRepos.mutateAsync({ serverId }),
				"Cleaned patch caches",
				"Couldn't clean patch caches",
			),
		builder: () =>
			run(
				() => cleanDockerBuilder.mutateAsync({ serverId }),
				"Cleaned the Docker builder",
				"Couldn't clean the Docker builder",
			),
		monitoring: () =>
			run(
				() => cleanMonitoring.mutateAsync(),
				"Cleaned monitoring data",
				"Couldn't clean monitoring data",
			),
		all: () =>
			run(
				() => cleanAll.mutateAsync({ serverId }),
				"Cleaning in progress",
				"Couldn't clean everything",
			),
	};

	return (
		<ButtonDropdown
			loading={busy}
			disabled={busy}
			items={[
				{ id: "images", text: "Clean unused images" },
				{ id: "volumes", text: "Clean unused volumes" },
				{ id: "containers", text: "Clean stopped containers" },
				{ id: "patches", text: "Clean patch caches" },
				{ id: "builder", text: "Clean Docker builder and system" },
				...(serverId ? [] : [{ id: "monitoring", text: "Clean monitoring" }]),
				{ id: "all", text: "Clean all" },
			]}
			onItemClick={({ detail }) => void actions[detail.id]?.()}
		>
			Space
		</ButtonDropdown>
	);
};
