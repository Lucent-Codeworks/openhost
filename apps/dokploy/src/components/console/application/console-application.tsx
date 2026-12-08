import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ShowDeployments } from "~/components/dashboard/application/deployments/show-deployments";
import { ShowIconSettings } from "~/components/dashboard/application/icon/show-icon-settings";
import { ShowPatches } from "~/components/dashboard/application/patches/show-patches";
import { ShowSchedules } from "~/components/dashboard/application/schedules/show-schedules";
import { ShowVolumeBackups } from "~/components/dashboard/application/volume-backups/show-volume-backups";
import { ServiceMonitoring } from "~/components/dashboard/monitoring/service-monitoring";
import { UseKeyboardNav } from "~/hooks/use-keyboard-nav";
import { api } from "~/utils/api";
import { ServicePage, ServicePageLoading } from "../service-page";
import { AdvancedPanel } from "./advanced-panel";
import { ApplicationActions } from "./application-actions";
import { ApplicationDetails } from "./application-details";
import { ApplicationConfiguration } from "./configuration";
import { DomainsPanel } from "./domains-panel";
import { EnvironmentPanel } from "./environment-panel";
import { LogsPanel } from "./logs-panel";
import { PreviewDeploymentsPanel } from "./preview-deployments-panel";

const ROUTE =
	"/dashboard/project/$projectId/environment/$environmentId/services/application/$applicationId";

export const ConsoleApplication = () => {
	const { applicationId } = useParams({ from: ROUTE });
	const { tab = "general" } = useSearch({ from: ROUTE });
	const navigate = useNavigate({ from: ROUTE });

	// Polls so status and deployments update while a build runs, as the
	// classic page does.
	const { data: application } = api.application.one.useQuery(
		{ applicationId },
		{ refetchInterval: 5000 },
	);
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: hostIp } = api.settings.getIp.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();

	if (!application) {
		return (
			<>
				<UseKeyboardNav forPage="application" />
				<ServicePageLoading />
			</>
		);
	}

	const serverInactive = application.server?.serverStatus === "inactive";
	const showMonitoring =
		!!permissions?.monitoring.read &&
		((!!application.serverId && !!isCloud) || !application.server);
	const tabLink = (target: string) => ({
		to: "." as const,
		search: { tab: target },
	});

	return (
		<>
			<UseKeyboardNav forPage="application" />
			<ServicePage
				title={
					<span className="inline-flex min-w-0 items-center gap-2">
						<ShowIconSettings
							serviceId={applicationId}
							serviceType="application"
							icon={application.icon}
						/>
						{application.name}
					</span>
				}
				description={application.description}
				actions={
					<ApplicationActions
						application={application}
						disabled={serverInactive}
					/>
				}
				inactiveServer={serverInactive ? application.server?.name : null}
				details={
					<ApplicationDetails
						application={application}
						hostIp={hostIp ?? undefined}
						tabLink={tabLink}
					/>
				}
				activeTabId={tab}
				onTabChange={(next) => navigate({ search: { tab: next } })}
				tabs={[
					{
						id: "general",
						label: "Configuration",
						content: (
							<ApplicationConfiguration
								application={application}
								canEdit={!!permissions?.service.create}
							/>
						),
					},
					{
						id: "environment",
						label: "Environment",
						show: !!permissions?.envVars.read,
						content: (
							<EnvironmentPanel
								application={application}
								canEdit={!!permissions?.envVars.write}
							/>
						),
					},
					{
						id: "domains",
						label: "Domains",
						show: !!permissions?.domain.read,
						content: <DomainsPanel applicationId={applicationId} />,
					},
					{
						id: "deployments",
						label: "Deployments",
						show: !!permissions?.deployment.read,
						content: (
							<ShowDeployments
								id={applicationId}
								type="application"
								serverId={application.serverId ?? undefined}
								refreshToken={application.refreshToken ?? ""}
							/>
						),
					},
					{
						id: "preview-deployments",
						label: "Preview deployments",
						show: !!permissions?.deployment.read,
						content: <PreviewDeploymentsPanel application={application} />,
					},
					{
						id: "logs",
						label: "Logs",
						show: !!permissions?.logs.read,
						content: (
							<LogsPanel
								appName={application.appName}
								serverId={application.serverId}
								serviceId={applicationId}
							/>
						),
					},
					{
						id: "monitoring",
						label: "Monitoring",
						show: showMonitoring,
						content: (
							<ServiceMonitoring
								appName={application.appName}
								serviceId={applicationId}
								server={
									application.serverId && isCloud ? application.server : null
								}
							/>
						),
					},
					{
						id: "schedules",
						label: "Schedules",
						show: !!permissions?.schedule.read,
						content: (
							<ShowSchedules id={applicationId} scheduleType="application" />
						),
					},
					{
						id: "volume-backups",
						label: "Volume backups",
						show: !!permissions?.volumeBackup.read,
						content: (
							<ShowVolumeBackups
								id={applicationId}
								type="application"
								serverId={application.serverId ?? undefined}
							/>
						),
					},
					{
						id: "patches",
						label: "Patches",
						show: application.sourceType !== "docker",
						content: <ShowPatches id={applicationId} type="application" />,
					},
					{
						id: "advanced",
						label: "Advanced",
						show: !!permissions?.service.create,
						content: <AdvancedPanel application={application} />,
					},
				]}
			/>
		</>
	);
};
