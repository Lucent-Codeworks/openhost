import SpaceBetween from "@cloudscape-design/components/space-between";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import {
	ServiceActionsMenu,
	ServiceDetails,
	ServicePage,
	ServicePageLoading,
} from "~/components/console/service-page";
import { ShowImport } from "~/components/dashboard/application/advanced/import/show-import";
import { ShowVolumes } from "~/components/dashboard/application/advanced/volumes/show-volumes";
import { ShowDeployments } from "~/components/dashboard/application/deployments/show-deployments";
import { ShowDomains } from "~/components/dashboard/application/domains/show-domains";
import { ShowEnvironment } from "~/components/dashboard/application/environment/show-environment";
import { ShowIconSettings } from "~/components/dashboard/application/icon/show-icon-settings";
import { ShowPatches } from "~/components/dashboard/application/patches/show-patches";
import { ShowSchedules } from "~/components/dashboard/application/schedules/show-schedules";
import { ShowVolumeBackups } from "~/components/dashboard/application/volume-backups/show-volume-backups";
import { AddCommandCompose } from "~/components/dashboard/compose/advanced/add-command";
import { IsolatedDeploymentTab } from "~/components/dashboard/compose/advanced/add-isolation";
import { FreshVolumes } from "~/components/dashboard/compose/advanced/fresh-volumes";
import { ShowComposeContainers } from "~/components/dashboard/compose/containers/show-compose-containers";
import { ShowGeneralCompose } from "~/components/dashboard/compose/general/show";
import { ShowDockerLogsCompose } from "~/components/dashboard/compose/logs/show";
import { ShowDockerLogsStack } from "~/components/dashboard/compose/logs/show-stack";
import { UpdateCompose } from "~/components/dashboard/compose/update-compose";
import { ShowBackups } from "~/components/dashboard/database/backups/show-backups";
import { ComposeFreeMonitoring } from "~/components/dashboard/monitoring/free/container/show-free-compose-monitoring";
import { ComposePaidMonitoring } from "~/components/dashboard/monitoring/paid/container/show-paid-compose-monitoring";
import { AssignComposeNetworks } from "~/components/dashboard/networks/assign-compose-networks";
import { UseKeyboardNav } from "~/hooks/use-keyboard-nav";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/compose/$composeId",
)({
	validateSearch: (search: Record<string, unknown>): { tab?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
	}),
	loader: async ({ context, params }) => {
		const compose = await context.trpc.compose.one
			.fetch({ composeId: params.composeId })
			.catch(() => null);
		if (!compose) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: compose.name,
			projectName: compose.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Compose: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Service,
});

function Service() {
	const { composeId } = Route.useParams();
	const { tab = "general" } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const { data } = api.compose.one.useQuery({ composeId });
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: hostIp } = api.settings.getIp.useQuery();

	if (!data) {
		return (
			<>
				<UseKeyboardNav forPage="compose" />
				<ServicePageLoading />
			</>
		);
	}

	const appType = data.composeType || "docker-compose";
	const serverId = data.serverId || "";
	const usesAgent = !!data.serverId && !!isCloud;

	return (
		<>
			<UseKeyboardNav forPage="compose" />
			<ServicePage
				title={
					<span className="inline-flex min-w-0 items-center gap-2">
						<ShowIconSettings
							serviceId={composeId}
							serviceType="compose"
							icon={data.icon}
						/>
						<span className="truncate">{data.name}</span>
					</span>
				}
				description={data.description}
				actions={
					<ServiceActionsMenu
						id={composeId}
						type="compose"
						serverId={data.serverId}
						edit={(props) => <UpdateCompose composeId={composeId} {...props} />}
					/>
				}
				inactiveServer={
					data.server?.serverStatus === "inactive" ? data.server.name : null
				}
				details={
					<ServiceDetails
						status={data.composeStatus}
						appName={data.appName}
						serverName={data.server?.name}
						serverIp={data.server?.ipAddress || hostIp}
						items={[
							{
								label: "Type",
								value: appType === "stack" ? "Docker stack" : "Docker Compose",
							},
						]}
					/>
				}
				activeTabId={tab}
				onTabChange={(next) => navigate({ search: { tab: next } })}
				tabs={[
					{
						id: "general",
						label: "General",
						content: <ShowGeneralCompose composeId={composeId} />,
					},
					{
						id: "environment",
						label: "Environment",
						show: !!permissions?.envVars.read,
						content: <ShowEnvironment id={composeId} type="compose" />,
					},
					{
						id: "domains",
						label: "Domains",
						show: !!permissions?.domain.read,
						content: <ShowDomains id={composeId} type="compose" />,
					},
					{
						id: "deployments",
						label: "Deployments",
						show: !!permissions?.deployment.read,
						content: (
							<ShowDeployments
								id={composeId}
								type="compose"
								serverId={serverId}
								refreshToken={data.refreshToken || ""}
							/>
						),
					},
					{
						id: "containers",
						label: "Containers",
						show: !!permissions?.service.read,
						content: (
							<ShowComposeContainers
								serverId={data.serverId || undefined}
								appName={data.appName}
								appType={appType}
								serviceId={composeId}
							/>
						),
					},
					{
						id: "backups",
						label: "Backups",
						show: !!permissions?.service.create,
						content: <ShowBackups id={composeId} backupType="compose" />,
					},
					{
						id: "schedules",
						label: "Schedules",
						show: !!permissions?.schedule.read,
						content: <ShowSchedules id={composeId} scheduleType="compose" />,
					},
					{
						id: "volumeBackups",
						label: "Volume backups",
						show: !!permissions?.volumeBackup.read,
						content: (
							<ShowVolumeBackups
								id={composeId}
								type="compose"
								serverId={serverId}
							/>
						),
					},
					{
						id: "logs",
						label: "Logs",
						show: !!permissions?.logs.read,
						content:
							appType === "docker-compose" ? (
								<ShowDockerLogsCompose
									serverId={serverId}
									appName={data.appName}
									appType={appType}
									serviceId={composeId}
								/>
							) : (
								<ShowDockerLogsStack
									serverId={serverId}
									appName={data.appName}
									serviceId={composeId}
								/>
							),
					},
					{
						id: "patches",
						label: "Patches",
						show: data.sourceType !== "raw",
						content: <ShowPatches id={composeId} type="compose" />,
					},
					{
						id: "monitoring",
						label: "Monitoring",
						show: !!permissions?.monitoring.read && (usesAgent || !data.server),
						content: usesAgent ? (
							<ComposePaidMonitoring
								serverId={serverId}
								baseUrl={`http://${data.server?.ipAddress}:${data.server?.metricsConfig?.server?.port}`}
								appName={data.appName}
								token={data.server?.metricsConfig?.server?.token || ""}
								appType={appType}
							/>
						) : (
							<ComposeFreeMonitoring
								serverId={serverId}
								appName={data.appName}
								appType={appType}
								serviceId={composeId}
							/>
						),
					},
					{
						id: "advanced",
						label: "Advanced",
						show: !!permissions?.service.create,
						content: (
							<SpaceBetween size="l">
								<AddCommandCompose composeId={composeId} />
								<ShowVolumes id={composeId} type="compose" />
								<ShowImport composeId={composeId} />
								<AssignComposeNetworks composeId={composeId} />
								<IsolatedDeploymentTab composeId={composeId} />
								<FreshVolumes composeId={composeId} />
							</SpaceBetween>
						),
					},
				]}
			/>
		</>
	);
}
