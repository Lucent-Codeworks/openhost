import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import type { ReactNode } from "react";
import {
	ServiceActionsMenu,
	ServicePage,
	ServicePageLoading,
} from "~/components/console/service-page";
import {
	DEPLOY_STATUS,
	type DeployStatus,
} from "~/components/console/service-status";
import { ShowEnvironment } from "~/components/dashboard/application/environment/show-environment";
import { ShowDockerLogs } from "~/components/dashboard/application/logs/show";
import { ShowBackups } from "~/components/dashboard/database/backups/show-backups";
import {
	type MonitoredServer,
	ServiceMonitoring,
} from "~/components/dashboard/monitoring/service-monitoring";
import type { EditServiceModalProps } from "~/components/dashboard/shared/edit-service-modal";
import { ShowDatabaseAdvancedSettings } from "~/components/dashboard/shared/show-database-advanced-settings";
import { DB_ENGINE_ICONS } from "~/components/icons/data-tools-icons";
import { api } from "~/utils/api";

export type DatabaseType =
	| "postgres"
	| "mysql"
	| "mariadb"
	| "mongo"
	| "redis"
	| "libsql";

const ENGINE: Record<DatabaseType, string> = {
	postgres: "PostgreSQL",
	mysql: "MySQL",
	mariadb: "MariaDB",
	mongo: "MongoDB",
	redis: "Redis",
	libsql: "libSQL",
};

/** The fields every database's `one` query returns that this page reads. */
type DatabaseData = {
	name: string;
	description?: string | null;
	appName: string;
	applicationStatus: DeployStatus;
	serverId?: string | null;
	dockerImage?: string | null;
	server?:
		| (MonitoredServer & { name: string; serverStatus?: string | null })
		| null;
};

type Props = {
	type: DatabaseType;
	id: string;
	data: DatabaseData | undefined;
	tab: string;
	onTabChange: (tab: string) => void;
	/** The General tab: settings and credentials. */
	general: ReactNode;
	edit: (props: Required<Omit<EditServiceModalProps, "children">>) => ReactNode;
};

export const DatabasePage = ({
	type,
	id,
	data,
	tab,
	onTabChange,
	general,
	edit,
}: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: hostIp } = api.settings.getIp.useQuery();

	if (!data) return <ServicePageLoading />;

	const Icon = DB_ENGINE_ICONS[type];
	const status = DEPLOY_STATUS[data.applicationStatus] ?? DEPLOY_STATUS.idle;
	const ip = data.server?.ipAddress || hostIp;
	const showMonitoring =
		!!permissions?.monitoring.read &&
		((!!data.serverId && !!isCloud) || !data.server);

	return (
		<ServicePage
			title={
				<span className="inline-flex min-w-0 items-center gap-2">
					<Icon className="size-6 shrink-0" />
					<span className="truncate">{data.name}</span>
				</span>
			}
			description={data.description}
			actions={
				<ServiceActionsMenu
					id={id}
					type={type}
					serverId={data.serverId}
					edit={edit}
				/>
			}
			inactiveServer={
				data.server?.serverStatus === "inactive" ? data.server.name : null
			}
			details={
				<Container header={<Header variant="h2">Details</Header>}>
					<KeyValuePairs
						columns={4}
						items={[
							{
								label: "Status",
								value: (
									<StatusIndicator type={status.type}>
										{status.label}
									</StatusIndicator>
								),
							},
							{
								label: "Engine",
								value: data.dockerImage
									? `${ENGINE[type]} (${data.dockerImage})`
									: ENGINE[type],
							},
							{
								label: "App name",
								value: (
									<CopyToClipboard
										variant="inline"
										textToCopy={data.appName}
										copySuccessText="App name copied"
										copyErrorText="Couldn't copy the app name"
									/>
								),
							},
							{
								label: "Server",
								value: ip ? (
									<SpaceBetween direction="horizontal" size="xxs">
										<span>{data.server?.name ?? "This server"}</span>
										<CopyToClipboard
											variant="inline"
											textToCopy={ip}
											copySuccessText="IP address copied"
											copyErrorText="Couldn't copy the IP address"
										/>
									</SpaceBetween>
								) : (
									(data.server?.name ?? "This server")
								),
							},
						]}
					/>
				</Container>
			}
			activeTabId={tab}
			onTabChange={onTabChange}
			tabs={[
				{ id: "general", label: "General", content: general },
				{
					id: "environment",
					label: "Environment",
					show: !!permissions?.envVars.read,
					content: <ShowEnvironment id={id} type={type} />,
				},
				{
					id: "logs",
					label: "Logs",
					show: !!permissions?.logs.read,
					content: (
						<ShowDockerLogs
							serverId={data.serverId || ""}
							appName={data.appName}
							serviceId={id}
						/>
					),
				},
				{
					id: "monitoring",
					label: "Monitoring",
					show: showMonitoring,
					content: (
						<ServiceMonitoring
							appName={data.appName}
							serviceId={id}
							server={data.serverId && isCloud ? data.server : null}
						/>
					),
				},
				// Redis has no backup support.
				...(type === "redis"
					? []
					: [
							{
								id: "backups",
								label: "Backups",
								content: (
									<ShowBackups
										id={id}
										databaseType={type}
										backupType="database"
									/>
								),
							},
						]),
				{
					id: "advanced",
					label: "Advanced",
					show: !!permissions?.service.create,
					content: <ShowDatabaseAdvancedSettings id={id} type={type} />,
				},
			]}
		/>
	);
};
