import {
	Link,
	useNavigate,
	useParams,
	useSearch,
} from "@tanstack/react-router";
import { ShowClusterSettings } from "~/components/dashboard/application/advanced/cluster/show-cluster-settings";
import { ShowHighAvailability } from "~/components/dashboard/application/advanced/cluster/show-high-availability";
import { AddCommand } from "~/components/dashboard/application/advanced/general/add-command";
import { ShowPorts } from "~/components/dashboard/application/advanced/ports/show-port";
import { ShowRedirects } from "~/components/dashboard/application/advanced/redirects/show-redirects";
import { ShowSecurity } from "~/components/dashboard/application/advanced/security/show-security";
import { ShowBuildServer } from "~/components/dashboard/application/advanced/show-build-server";
import { ShowResources } from "~/components/dashboard/application/advanced/show-resources";
import { ShowTraefikConfig } from "~/components/dashboard/application/advanced/traefik/show-traefik-config";
import { ShowVolumes } from "~/components/dashboard/application/advanced/volumes/show-volumes";
import { ShowBuildChooseForm } from "~/components/dashboard/application/build/show";
import { ShowDeployments } from "~/components/dashboard/application/deployments/show-deployments";
import { ShowDomains } from "~/components/dashboard/application/domains/show-domains";
import { ShowEnvironment } from "~/components/dashboard/application/environment/show";
import { ShowProviderForm } from "~/components/dashboard/application/general/generic/show";
import { ShowIconSettings } from "~/components/dashboard/application/icon/show-icon-settings";
import { ShowDockerLogs } from "~/components/dashboard/application/logs/show";
import { ShowPatches } from "~/components/dashboard/application/patches/show-patches";
import { ShowPreviewDeployments } from "~/components/dashboard/application/preview-deployments/show-preview-deployments";
import { ShowSchedules } from "~/components/dashboard/application/schedules/show-schedules";
import { ShowVolumeBackups } from "~/components/dashboard/application/volume-backups/show-volume-backups";
import { ContainerFreeMonitoring } from "~/components/dashboard/monitoring/free/container/show-free-container-monitoring";
import { ContainerPaidMonitoring } from "~/components/dashboard/monitoring/paid/container/show-paid-container-monitoring";
import { AssignNetworks } from "~/components/dashboard/networks/assign-networks";
import { AdvanceBreadcrumb } from "~/components/shared/advance-breadcrumb";
import { Skeleton } from "~/components/ui/skeleton";
import { Switch } from "~/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { UseKeyboardNav } from "~/hooks/use-keyboard-nav";
import { api, type RouterOutputs } from "~/utils/api";
import { Container } from "../container";
import { notify } from "../notify";
import { PageHeader } from "../page-header";
import { StatusIndicator } from "../status-indicator";
import { ApplicationActions } from "./application-actions";
import { ApplicationDetails } from "./application-details";

const ROUTE =
	"/dashboard/project/$projectId/environment/$environmentId/services/application/$applicationId";

type Application = RouterOutputs["application"]["one"];

const DeploymentOptions = ({ application }: { application: Application }) => {
	const utils = api.useUtils();
	const update = api.application.update.useMutation();
	const { applicationId } = application;

	const toggle = async (
		patch: { autoDeploy: boolean } | { cleanCache: boolean },
		label: string,
	) => {
		try {
			await update.mutateAsync({ applicationId, ...patch });
			await utils.application.one.invalidate({ applicationId });
		} catch (error) {
			notify("error", {
				header: `Couldn't update ${label.toLowerCase()}`,
				content: error instanceof Error ? error.message : "Unknown error",
			});
		}
	};

	const options = [
		{
			id: "auto-deploy",
			label: "Auto-deploy",
			description: "Deploy automatically when the source changes.",
			checked: !!application.autoDeploy,
			onChange: (on: boolean) => toggle({ autoDeploy: on }, "Auto-deploy"),
		},
		{
			id: "clean-cache",
			label: "Clean build cache",
			description:
				"Build from scratch every time. Slower, but avoids stale dependencies.",
			checked: !!application.cleanCache,
			onChange: (on: boolean) =>
				toggle({ cleanCache: on }, "Clean build cache"),
		},
	];

	return (
		<Container header={<h2 className="font-bold">Deployment options</h2>}>
			<div className="grid gap-4 sm:grid-cols-2">
				{options.map((option) => (
					<div key={option.id} className="flex items-start gap-3">
						<Switch
							id={option.id}
							checked={option.checked}
							onCheckedChange={option.onChange}
							disabled={update.isPending}
							className="mt-0.5"
						/>
						<label htmlFor={option.id} className="text-sm">
							<span className="font-semibold">{option.label}</span>
							<span className="block text-muted-foreground">
								{option.description}
							</span>
						</label>
					</div>
				))}
			</div>
		</Container>
	);
};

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
				<AdvanceBreadcrumb />
				<div className="flex flex-col gap-4">
					<Skeleton className="h-10 w-72" />
					<Skeleton className="h-36 w-full" />
				</div>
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

	const tabs = [
		{ id: "general", label: "Configuration", show: true },
		{
			id: "environment",
			label: "Environment",
			show: !!permissions?.envVars.read,
		},
		{ id: "domains", label: "Domains", show: !!permissions?.domain.read },
		{
			id: "deployments",
			label: "Deployments",
			show: !!permissions?.deployment.read,
		},
		{
			id: "preview-deployments",
			label: "Preview deployments",
			show: !!permissions?.deployment.read,
		},
		{ id: "logs", label: "Logs", show: !!permissions?.logs.read },
		{ id: "monitoring", label: "Monitoring", show: showMonitoring },
		{ id: "schedules", label: "Schedules", show: !!permissions?.schedule.read },
		{
			id: "volume-backups",
			label: "Volume backups",
			show: !!permissions?.volumeBackup.read,
		},
		{
			id: "patches",
			label: "Patches",
			show: application.sourceType !== "docker",
		},
		{ id: "advanced", label: "Advanced", show: !!permissions?.service.create },
	].filter((t) => t.show);

	return (
		<div className="pb-10">
			<UseKeyboardNav forPage="application" />
			<AdvanceBreadcrumb />
			<div className="flex w-full flex-col gap-4">
				<PageHeader
					title={
						<span className="inline-flex min-w-0 items-center gap-3">
							<ShowIconSettings
								serviceId={applicationId}
								serviceType="application"
								icon={application.icon}
							/>
							<span className="truncate">{application.name}</span>
						</span>
					}
					description={application.description || undefined}
					actions={
						<ApplicationActions
							application={application}
							disabled={serverInactive}
						/>
					}
				/>

				{serverInactive && (
					<Container>
						<StatusIndicator type="warning">
							{application.server?.name} is inactive
						</StatusIndicator>
						<p className="mt-1 text-sm text-muted-foreground">
							This application can't be deployed or managed until its server is
							active again.{" "}
							<Link
								to="/dashboard/settings/servers"
								className="text-primary hover:underline"
							>
								Go to servers
							</Link>
						</p>
					</Container>
				)}

				<ApplicationDetails
					application={application}
					hostIp={hostIp ?? undefined}
					tabLink={tabLink}
				/>

				{!serverInactive && (
					<Tabs
						value={tab}
						onValueChange={(next) => navigate({ search: { tab: next } })}
						className="w-full"
					>
						<div className="overflow-x-auto border-b">
							<TabsList variant="line" className="h-auto">
								{tabs.map((t) => (
									<TabsTrigger key={t.id} value={t.id}>
										{t.label}
									</TabsTrigger>
								))}
							</TabsList>
						</div>

						<TabsContent value="general" className="flex flex-col gap-4 pt-4">
							<ShowProviderForm applicationId={applicationId} />
							<ShowBuildChooseForm applicationId={applicationId} />
							{permissions?.service.create && (
								<DeploymentOptions application={application} />
							)}
						</TabsContent>
						{permissions?.envVars.read && (
							<TabsContent value="environment" className="pt-4">
								<ShowEnvironment applicationId={applicationId} />
							</TabsContent>
						)}
						{permissions?.domain.read && (
							<TabsContent value="domains" className="pt-4">
								<ShowDomains id={applicationId} type="application" />
							</TabsContent>
						)}
						{permissions?.deployment.read && (
							<>
								<TabsContent value="deployments" className="pt-4">
									<ShowDeployments
										id={applicationId}
										type="application"
										serverId={application.serverId || ""}
										refreshToken={application.refreshToken || ""}
									/>
								</TabsContent>
								<TabsContent value="preview-deployments" className="pt-4">
									<ShowPreviewDeployments applicationId={applicationId} />
								</TabsContent>
							</>
						)}
						{permissions?.logs.read && (
							<TabsContent value="logs" className="pt-4">
								<ShowDockerLogs
									appName={application.appName}
									serverId={application.serverId || ""}
									serviceId={applicationId}
								/>
							</TabsContent>
						)}
						{showMonitoring && (
							<TabsContent value="monitoring" className="pt-4">
								<Container>
									{application.serverId && isCloud ? (
										<ContainerPaidMonitoring
											appName={application.appName}
											baseUrl={`http://${application.server?.ipAddress}:${application.server?.metricsConfig?.server?.port}`}
											token={
												application.server?.metricsConfig?.server?.token || ""
											}
										/>
									) : (
										<ContainerFreeMonitoring
											appName={application.appName}
											serviceId={applicationId}
										/>
									)}
								</Container>
							</TabsContent>
						)}
						{permissions?.schedule.read && (
							<TabsContent value="schedules" className="pt-4">
								<ShowSchedules id={applicationId} scheduleType="application" />
							</TabsContent>
						)}
						{permissions?.volumeBackup.read && (
							<TabsContent value="volume-backups" className="pt-4">
								<ShowVolumeBackups
									id={applicationId}
									type="application"
									serverId={application.serverId || ""}
								/>
							</TabsContent>
						)}
						<TabsContent value="patches" className="pt-4">
							<ShowPatches id={applicationId} type="application" />
						</TabsContent>
						{permissions?.service.create && (
							<TabsContent
								value="advanced"
								className="flex flex-col gap-4 pt-4"
							>
								<AddCommand applicationId={applicationId} />
								<ShowHighAvailability applicationId={applicationId} />
								<ShowClusterSettings id={applicationId} type="application" />
								<ShowBuildServer applicationId={applicationId} />
								<ShowResources id={applicationId} type="application" />
								<ShowVolumes id={applicationId} type="application" />
								<AssignNetworks id={applicationId} type="application" />
								<ShowRedirects applicationId={applicationId} />
								<ShowSecurity applicationId={applicationId} />
								<ShowPorts applicationId={applicationId} />
								<ShowTraefikConfig applicationId={applicationId} />
							</TabsContent>
						)}
					</Tabs>
				)}
			</div>
		</div>
	);
};
