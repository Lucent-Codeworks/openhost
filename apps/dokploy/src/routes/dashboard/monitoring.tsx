import Box from "@cloudscape-design/components/box";
import Spinner from "@cloudscape-design/components/spinner";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { ContainerFreeMonitoring } from "~/components/dashboard/monitoring/free/container/show-free-container-monitoring";
import { ShowPaidMonitoring } from "~/components/dashboard/monitoring/paid/servers/show-paid-monitoring";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { api } from "~/utils/api";

const BASE_URL = "http://localhost:3001/metrics";

const DEFAULT_TOKEN = "metrics";

export const Route = createFileRoute("/dashboard/monitoring")({
	beforeLoad: async ({ context }) => {
		if (await context.trpc.settings.isCloud.fetch()) {
			throw redirect({ to: "/dashboard/home" });
		}
		const permissions = await context.trpc.user.getPermissions
			.fetch()
			.catch(() => null);
		if (!permissions?.monitoring.read || !permissions.docker.read) {
			throw redirect({ to: "/dashboard/home" });
		}
	},
	component: Dashboard,
});

function Dashboard() {
	const [paidMonitoring] = useLocalStorage("monitoring-enabled", false);
	const { data: monitoring, isPending } = api.user.getMetricsToken.useQuery();

	if (isPending) {
		return (
			<Box textAlign="center" padding="xxl">
				<Spinner size="large" />
			</Box>
		);
	}

	if (!paidMonitoring) {
		return <ContainerFreeMonitoring appName="dokploy" />;
	}

	return (
		<ShowPaidMonitoring
			BASE_URL={
				process.env.NODE_ENV === "production"
					? `http://${monitoring?.serverIp}:${monitoring?.metricsConfig?.server?.port}/metrics`
					: BASE_URL
			}
			token={
				process.env.NODE_ENV === "production"
					? monitoring?.metricsConfig?.server?.token
					: DEFAULT_TOKEN
			}
		/>
	);
}
