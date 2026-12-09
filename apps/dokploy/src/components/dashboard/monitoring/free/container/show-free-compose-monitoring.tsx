import { useComposeContainerPicker } from "../../compose-container-picker";
import { ContainerFreeMonitoring } from "./show-free-container-monitoring";

interface Props {
	appName: string;
	serverId?: string;
	appType: "stack" | "docker-compose";
	serviceId?: string;
}

export const ComposeFreeMonitoring = ({
	appName,
	appType = "stack",
	serverId,
	serviceId,
}: Props) => {
	const { containerName, picker } = useComposeContainerPicker({
		appName,
		appType,
		serverId,
	});
	return (
		<ContainerFreeMonitoring
			appName={containerName}
			appType={appType}
			serviceId={serviceId}
			actions={picker}
		/>
	);
};
