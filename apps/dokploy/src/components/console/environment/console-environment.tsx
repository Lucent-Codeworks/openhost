import {
	Link,
	useNavigate,
	useParams,
	useSearch,
} from "@tanstack/react-router";
import { RotateCw, SquareTerminal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AdvancedEnvironmentSelector } from "~/components/dashboard/project/advanced-environment-selector";
import {
	BulkServiceActions,
	CreateServiceMenu,
	type EnvironmentService,
	extractServicesFromEnvironment,
} from "~/components/dashboard/project/environment-services";
import { EnvironmentVariables } from "~/components/dashboard/project/environment-variables";
import { ProjectEnvironment } from "~/components/dashboard/projects/project-environment";
import { AdvanceBreadcrumb } from "~/components/shared/advance-breadcrumb";
import { DateTooltip } from "~/components/shared/date-tooltip";
import {
	SERVICE_TYPE_OPTIONS,
	ServiceTypeIcon,
} from "~/components/shared/service-type-icon";
import { Button } from "~/components/ui/button";
import { api } from "~/utils/api";
import { useDebounce } from "~/utils/hooks/use-debounce";
import { Container, ContainerHeader } from "../container";
import { FilterBar, type FilterProperty } from "../filter-bar";
import { PageHeader } from "../page-header";
import { type ResourceColumn, ResourceTable } from "../resource-table";
import { serviceLink } from "../service-link";
import { StatusIndicator, type StatusType } from "../status-indicator";
import {
	ComposeChildRows,
	ComposeRuntime,
	useComposeHealth,
} from "./compose-containers";

const ROUTE = "/dashboard/project/$projectId/environment/$environmentId/";

// Services without a remote server run on the openhost host itself.
const HOST_SERVER = "local";

// "running" is set while a deploy is in progress, not while the service is up.
const STATUS: Record<
	NonNullable<EnvironmentService["status"]>,
	{ type: StatusType; label: string; rank: number }
> = {
	error: { type: "error", label: "Failed", rank: 0 },
	running: { type: "in-progress", label: "Deploying", rank: 1 },
	done: { type: "success", label: "Deployed", rank: 2 },
	idle: { type: "stopped", label: "Not deployed", rank: 3 },
};

const typeLabel = (type: EnvironmentService["type"]) =>
	SERVICE_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type;

const serviceColumns = (
	projectId: string,
	environmentId: string,
	health: ReturnType<typeof useComposeHealth>,
): ResourceColumn<EnvironmentService>[] => [
	{
		id: "name",
		header: "Name",
		isRowHeader: true,
		sortValue: (s) => s.name.toLowerCase(),
		cell: (s) => (
			<Link
				{...serviceLink(projectId, environmentId, s)}
				className="inline-flex items-center gap-2 font-semibold text-primary hover:underline"
			>
				<ServiceTypeIcon
					type={s.type}
					icon={s.icon}
					className="size-4 text-foreground"
				/>
				{s.name}
			</Link>
		),
	},
	{
		id: "type",
		header: "Type",
		sortValue: (s) => typeLabel(s.type),
		cell: (s) => typeLabel(s.type),
	},
	{
		id: "status",
		header: "Status",
		sortValue: (s) => (s.status ? STATUS[s.status].rank : 4),
		cell: (s) => {
			const status = s.status ? STATUS[s.status] : STATUS.idle;
			return (
				<StatusIndicator type={status.type}>{status.label}</StatusIndicator>
			);
		},
	},
	{
		id: "runtime",
		header: "Runtime",
		sortValue: (s) => {
			const entry = health.get(s);
			return entry && entry.total > 0 ? entry.running / entry.total : undefined;
		},
		cell: (s) =>
			s.compose ? (
				<ComposeRuntime health={health.get(s)} loading={health.isPending} />
			) : (
				<span className="text-muted-foreground">-</span>
			),
	},
	{
		id: "server",
		header: "Server",
		sortValue: (s) => s.serverName ?? "",
		cell: (s) =>
			s.serverName ?? (
				<span className="text-muted-foreground">openhost host</span>
			),
	},
	{
		id: "description",
		header: "Description",
		defaultHidden: true,
		className: "max-w-xs",
		cell: (s) => (
			<span
				className="line-clamp-1 text-muted-foreground"
				title={s.description ?? ""}
			>
				{s.description || "-"}
			</span>
		),
	},
	{
		id: "lastDeploy",
		header: "Last deployed",
		sortValue: (s) => s.lastDeployDate?.getTime(),
		cell: (s) =>
			s.lastDeployDate ? (
				<DateTooltip
					date={s.lastDeployDate.toISOString()}
					className="whitespace-nowrap"
				/>
			) : (
				<span className="text-muted-foreground">-</span>
			),
	},
	{
		id: "created",
		header: "Created",
		sortValue: (s) => new Date(s.createdAt).getTime(),
		cell: (s) => (
			<DateTooltip date={s.createdAt} className="whitespace-nowrap" />
		),
	},
];

export const ConsoleEnvironment = () => {
	const { projectId, environmentId } = useParams({ from: ROUTE });
	const search = useSearch({ from: ROUTE });
	const navigate = useNavigate({ from: ROUTE });
	const urlQuery = search.q ?? "";

	const { data: project } = api.project.one.useQuery({ projectId });
	const {
		data: environment,
		isPending,
		isFetching,
		refetch,
	} = api.environment.one.useQuery({ environmentId });
	const { data: permissions } = api.user.getPermissions.useQuery();
	const utils = api.useUtils();
	const { data: isCloud } = api.settings.isCloud.useQuery();

	const [query, setQuery] = useState(urlQuery);
	const debouncedQuery = useDebounce(query, 300);
	const [selectedIds, setSelectedIds] = useState<string[]>([]);

	useEffect(() => {
		setQuery(urlQuery);
	}, [urlQuery]);

	useEffect(() => {
		if (debouncedQuery === urlQuery) return;
		navigate({
			search: (prev) => ({ ...prev, q: debouncedQuery || undefined }),
			replace: true,
		});
	}, [debouncedQuery, urlQuery, navigate]);

	// Selection belongs to one environment; switching environments starts fresh.
	useEffect(() => setSelectedIds([]), [environmentId]);

	const services = useMemo(
		() => extractServicesFromEnvironment(environment),
		[environment],
	);
	const typeFilter = search.types ?? [];

	const filtered = useMemo(() => {
		const needle = debouncedQuery.toLowerCase();
		return services.filter((service) => {
			if (
				needle &&
				!service.name.toLowerCase().includes(needle) &&
				!service.description?.toLowerCase().includes(needle)
			) {
				return false;
			}
			if (typeFilter.length > 0 && !typeFilter.includes(service.type)) {
				return false;
			}
			if (
				search.serverId &&
				(service.serverId ?? HOST_SERVER) !== search.serverId
			) {
				return false;
			}
			return true;
		});
	}, [services, debouncedQuery, typeFilter, search.serverId]);

	// Bulk actions only reach services the user can currently see.
	const visibleSelectedIds = selectedIds.filter((id) =>
		filtered.some((service) => service.id === id),
	);

	const serverOptions = useMemo(() => {
		const byId = new Map<string, string>();
		for (const service of services) {
			if (service.serverId && service.serverName) {
				byId.set(service.serverId, service.serverName);
			}
		}
		const hasHost = !isCloud && services.some((service) => !service.serverId);
		return [
			...(hasHost ? [{ value: HOST_SERVER, label: "openhost host" }] : []),
			...[...byId].map(([value, label]) => ({ value, label })),
		];
	}, [services, isCloud]);

	const setFilters = (patch: { serverId?: string; types?: string[] }) =>
		navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

	const properties: FilterProperty[] = [
		{
			key: "type",
			label: "Type",
			multiple: true,
			value: typeFilter,
			onChange: (types) =>
				setFilters({ types: types.length ? types : undefined }),
			options: SERVICE_TYPE_OPTIONS.map((option) => ({
				value: option.value,
				label: (
					<span className="inline-flex items-center gap-2">
						<option.icon className="size-4" />
						{option.label}
					</span>
				),
			})),
		},
		{
			key: "server",
			label: "Server",
			value: search.serverId ? [search.serverId] : [],
			onChange: ([serverId]) => setFilters({ serverId }),
			options: serverOptions,
		},
	];

	const clearFilters = () => {
		setQuery("");
		navigate({ search: {}, replace: true });
	};

	const health = useComposeHealth(services);
	const columns = serviceColumns(projectId, environmentId, health);

	// Container state isn't polled; this button is the one way to bring the
	// services, their health and any expanded containers up to date.
	const refreshAll = () => {
		refetch();
		utils.docker.getComposeHealth.invalidate();
		utils.docker.getContainersByAppNameMatch.invalidate();
	};
	const canCreate = !!permissions?.service.create;

	return (
		<>
			<AdvanceBreadcrumb />
			<div className="flex w-full flex-col gap-4">
				<PageHeader
					title={
						<span className="inline-flex flex-wrap items-center gap-2">
							{project?.name ?? environment?.project.name}
							<AdvancedEnvironmentSelector
								projectId={projectId}
								currentEnvironmentId={environmentId}
							/>
						</span>
					}
					description={environment?.description || undefined}
					actions={
						<>
							<EnvironmentVariables environmentId={environmentId}>
								<Button variant="outline" size="sm">
									<SquareTerminal />
									Environment variables
								</Button>
							</EnvironmentVariables>
							<ProjectEnvironment projectId={projectId}>
								<Button variant="outline" size="sm">
									Project variables
								</Button>
							</ProjectEnvironment>
						</>
					}
				/>
				<Container
					disableContentPadding
					header={
						<ContainerHeader
							title="Services"
							counter={isPending ? undefined : services.length}
							actions={
								<>
									<Button
										variant="outline"
										size="icon-sm"
										onClick={refreshAll}
										disabled={isFetching}
										aria-label="Refresh services"
									>
										<RotateCw
											className={isFetching ? "animate-spin" : undefined}
										/>
									</Button>
									<BulkServiceActions
										environmentId={environmentId}
										services={filtered}
										allServices={services}
										selectedIds={visibleSelectedIds}
										onClearSelection={() => setSelectedIds([])}
										onRefetch={refreshAll}
										label={
											visibleSelectedIds.length > 0
												? `Actions (${visibleSelectedIds.length})`
												: "Actions"
										}
										size="sm"
									/>
									{canCreate && (
										<CreateServiceMenu
											projectId={projectId}
											projectName={project?.name}
											environmentId={environmentId}
											size="sm"
										/>
									)}
								</>
							}
						/>
					}
				>
					<ResourceTable
						tableId="environment-services"
						ariaLabel="Services"
						items={filtered}
						columns={columns}
						getRowId={(s) => s.id}
						loading={isPending}
						expandable={{
							canExpand: (s) => !!s.compose,
							label: (s) => `${s.name} containers`,
							renderChildren: (s) => <ComposeChildRows service={s} />,
						}}
						selection={{
							mode: "multi",
							selectedIds: visibleSelectedIds,
							onChange: setSelectedIds,
						}}
						defaultSort={{ columnId: "lastDeploy", desc: true }}
						filter={
							<FilterBar
								query={query}
								onQueryChange={setQuery}
								placeholder="Find services"
								properties={properties}
								matchCount={filtered.length}
								totalCount={services.length}
								onClear={clearFilters}
							/>
						}
						empty={
							services.length === 0 ? (
								<div className="flex flex-col items-center gap-2">
									<p className="font-bold">No services</p>
									<p className="text-sm text-muted-foreground">
										Add an application, database or compose stack to this
										environment.
									</p>
									{canCreate && (
										<div className="mt-2">
											<CreateServiceMenu
												projectId={projectId}
												projectName={project?.name}
												environmentId={environmentId}
												size="sm"
											/>
										</div>
									)}
								</div>
							) : (
								<div className="flex flex-col items-center gap-2">
									<p className="font-bold">No matching services</p>
									<p className="text-sm text-muted-foreground">
										No services match the current filters.
									</p>
									<Button
										variant="outline"
										size="sm"
										className="mt-2"
										onClick={clearFilters}
									>
										Clear filters
									</Button>
								</div>
							)
						}
					/>
				</Container>
			</div>
		</>
	);
};
