import { ShowDockerLogs } from "~/components/dashboard/application/logs/show";

interface Props {
	appName: string;
	serverId?: string;
	appType: "stack" | "docker-compose";
	serviceId?: string;
}

export const ShowDockerLogsCompose = (props: Props) => (
	<ShowDockerLogs {...props} />
);
