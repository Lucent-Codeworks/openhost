import { ContainerFreeMonitoring } from "./free/container/show-free-container-monitoring";
import { ContainerPaidMonitoring } from "./paid/container/show-paid-container-monitoring";

export type MonitoredServer = {
	ipAddress: string;
	metricsConfig?: { server?: { port?: number; token?: string } } | null;
};

/**
 * Live container metrics for one service. With a `server`, metrics come from
 * that server's monitoring agent; otherwise they stream from Docker stats.
 */
export const ServiceMonitoring = ({
	appName,
	serviceId,
	server,
}: {
	appName: string;
	serviceId: string;
	server?: MonitoredServer | null;
}) =>
	server ? (
		<ContainerPaidMonitoring
			appName={appName}
			baseUrl={`http://${server.ipAddress}:${server.metricsConfig?.server?.port}`}
			token={server.metricsConfig?.server?.token || ""}
		/>
	) : (
		<ContainerFreeMonitoring appName={appName} serviceId={serviceId} />
	);
