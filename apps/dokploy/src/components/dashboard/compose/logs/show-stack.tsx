import { ShowDockerLogs } from "~/components/dashboard/application/logs/show";

interface Props {
	appName: string;
	serverId?: string;
	serviceId?: string;
}

export const ShowDockerLogsStack = (props: Props) => (
	<ShowDockerLogs {...props} appType="stack" />
);
