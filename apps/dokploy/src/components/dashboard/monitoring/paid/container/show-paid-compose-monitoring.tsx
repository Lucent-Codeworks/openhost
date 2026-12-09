import { useComposeContainerPicker } from "../../compose-container-picker";
import { ContainerPaidMonitoring } from "./show-paid-container-monitoring";

interface Props {
	appName: string;
	serverId?: string;
	appType: "stack" | "docker-compose";
	baseUrl: string;
	token: string;
}

export const ComposePaidMonitoring = ({
	appName,
	appType = "stack",
	serverId,
	baseUrl,
	token,
}: Props) => {
	const { containerName, picker } = useComposeContainerPicker({
		appName,
		appType,
		serverId,
	});
	return (
		<ContainerPaidMonitoring
			appName={containerName}
			baseUrl={baseUrl}
			token={token}
			actions={picker}
		/>
	);
};
