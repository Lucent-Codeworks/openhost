import Button from "@cloudscape-design/components/button";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

/** Picks one container of a compose or stack to monitor, with a restart button. */
export const useComposeContainerPicker = ({
	appName,
	appType,
	serverId,
}: {
	appName: string;
	appType: "stack" | "docker-compose";
	serverId?: string;
}) => {
	const { data, isPending } = api.docker.getContainersByAppNameMatch.useQuery(
		{ appName, appType, serverId },
		{ enabled: !!appName },
	);
	const [containerId, setContainerId] = useState<string>();
	const { mutateAsync: restart, isPending: isRestarting } =
		api.docker.restartContainer.useMutation();

	useEffect(() => {
		setContainerId((current) =>
			data?.some((c) => c.containerId === current)
				? current
				: data?.[0]?.containerId,
		);
	}, [data]);

	const selected = data?.find((c) => c.containerId === containerId);
	const options = (data ?? []).map((c) => ({
		value: c.containerId,
		label: c.name,
		description: c.containerId,
		labelTag: c.state,
	}));

	const picker = (
		<SpaceBetween direction="horizontal" size="xs">
			<div className="min-w-64">
				<Select
					selectedOption={options.find((o) => o.value === containerId) ?? null}
					onChange={({ detail }) => setContainerId(detail.selectedOption.value)}
					options={options}
					statusType={isPending ? "loading" : "finished"}
					loadingText="Loading containers"
					placeholder="Choose a container"
					empty="No containers found"
					filteringType="auto"
					ariaLabel="Container"
				/>
			</div>
			<Button
				iconName="refresh"
				disabled={!selected}
				loading={isRestarting}
				onClick={async () => {
					if (!selected) return;
					await restart({ containerId: selected.containerId })
						.then(() =>
							notify("success", { header: `Restarted ${selected.name}` }),
						)
						.catch((err) =>
							notify("error", {
								header: "Couldn't restart the container",
								content: err?.message,
							}),
						);
				}}
			>
				Restart
			</Button>
		</SpaceBetween>
	);

	return { containerName: selected?.name ?? "", picker };
};
