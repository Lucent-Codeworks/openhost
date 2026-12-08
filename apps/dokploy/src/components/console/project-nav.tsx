import { Link, linkOptions, useParams } from "@tanstack/react-router";
import { ArrowLeft, Layers } from "lucide-react";
import {
	SidebarGroup,
	SidebarGroupLabel,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarMenuSkeleton,
} from "~/components/ui/sidebar";
import { api } from "~/utils/api";
import {
	extractServicesFromEnvironment,
	SERVICE_QUERY_KEYS,
	type ServiceItem,
} from "../shared/advance-breadcrumb";
import { ServiceTypeIcon } from "../shared/service-type-icon";

const groupLabel = "h-7 text-[11px] font-bold uppercase tracking-wide";

const base =
	"/dashboard/project/$projectId/environment/$environmentId/services";

const serviceLink = (
	projectId: string,
	environmentId: string,
	service: ServiceItem,
) => {
	const params = { projectId, environmentId };
	switch (service.type) {
		case "application":
			return linkOptions({
				to: `${base}/application/$applicationId`,
				params: { ...params, applicationId: service.id },
			});
		case "compose":
			return linkOptions({
				to: `${base}/compose/$composeId`,
				params: { ...params, composeId: service.id },
			});
		case "postgres":
			return linkOptions({
				to: `${base}/postgres/$postgresId`,
				params: { ...params, postgresId: service.id },
			});
		case "mysql":
			return linkOptions({
				to: `${base}/mysql/$mysqlId`,
				params: { ...params, mysqlId: service.id },
			});
		case "mariadb":
			return linkOptions({
				to: `${base}/mariadb/$mariadbId`,
				params: { ...params, mariadbId: service.id },
			});
		case "mongo":
			return linkOptions({
				to: `${base}/mongo/$mongoId`,
				params: { ...params, mongoId: service.id },
			});
		case "redis":
			return linkOptions({
				to: `${base}/redis/$redisId`,
				params: { ...params, redisId: service.id },
			});
		case "libsql":
			return linkOptions({
				to: `${base}/libsql/$libsqlId`,
				params: { ...params, libsqlId: service.id },
			});
	}
};

export const ProjectNav = () => {
	const params = useParams({ strict: false });
	const projectId = params.projectId ?? "";
	const environmentId = params.environmentId ?? "";
	const serviceId = SERVICE_QUERY_KEYS.map((key) => params[key]).find(Boolean);

	const { data: project, isLoading: projectLoading } = api.project.one.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);
	const { data: environment, isLoading: environmentLoading } =
		api.environment.one.useQuery(
			{ environmentId },
			{ enabled: !!environmentId },
		);
	const services = extractServicesFromEnvironment(environment);

	return (
		<>
			<SidebarGroup className="py-1">
				<SidebarMenu>
					<SidebarMenuItem>
						<SidebarMenuButton asChild size="sm">
							<Link to="/dashboard/projects">
								<ArrowLeft />
								All projects
							</Link>
						</SidebarMenuButton>
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarGroup>

			<SidebarGroup className="py-1">
				<SidebarGroupLabel className={groupLabel}>
					<span className="truncate">{project?.name ?? "Project"}</span>
				</SidebarGroupLabel>
				<SidebarMenu>
					{projectLoading && <SidebarMenuSkeleton />}
					{project?.environments.map((env) => (
						<SidebarMenuItem key={env.environmentId}>
							<SidebarMenuButton
								asChild
								size="sm"
								isActive={env.environmentId === environmentId && !serviceId}
								className="data-active:font-semibold"
							>
								<Link
									to="/dashboard/project/$projectId/environment/$environmentId"
									params={{ projectId, environmentId: env.environmentId }}
								>
									<Layers />
									<span>{env.name}</span>
								</Link>
							</SidebarMenuButton>
						</SidebarMenuItem>
					))}
				</SidebarMenu>
			</SidebarGroup>

			{environmentId && (
				<SidebarGroup className="py-1">
					<SidebarGroupLabel className={groupLabel}>
						<span className="truncate">
							Services{environment ? ` · ${environment.name}` : ""}
						</span>
					</SidebarGroupLabel>
					<SidebarMenu>
						{environmentLoading && <SidebarMenuSkeleton />}
						{environment && services.length === 0 && (
							<p className="px-2 py-1 text-xs text-muted-foreground">
								No services in this environment yet.
							</p>
						)}
						{services.map((service) => (
							<SidebarMenuItem key={service.id}>
								<SidebarMenuButton
									asChild
									size="sm"
									isActive={service.id === serviceId}
									className="data-active:font-semibold"
								>
									<Link {...serviceLink(projectId, environmentId, service)}>
										<ServiceTypeIcon type={service.type} icon={service.icon} />
										<span>{service.name}</span>
									</Link>
								</SidebarMenuButton>
							</SidebarMenuItem>
						))}
					</SidebarMenu>
				</SidebarGroup>
			)}
		</>
	);
};
