import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ContainerActionsMenu } from "~/components/dashboard/docker/container-actions-menu";
import { AdvancedEnvironmentSelector } from "~/components/dashboard/project/advanced-environment-selector";
import {
	BulkServiceActions,
	CreateServiceMenu,
	type EnvironmentService,
	extractServicesFromEnvironment,
} from "~/components/dashboard/project/environment-services";
import { EnvironmentVariables } from "~/components/dashboard/project/environment-variables";
import { ProjectEnvironment } from "~/components/dashboard/projects/project-environment";
import { DateTooltip } from "~/components/shared/date-tooltip";
import {
	SERVICE_TYPE_OPTIONS,
	ServiceTypeIcon,
} from "~/components/shared/service-type-icon";
import { api } from "~/utils/api";
import { useDebounce } from "~/utils/hooks/use-debounce";
import { FilterBar, type FilterProperty } from "../filter-bar";
import { PageHeader } from "../page-header";
import { type ResourceColumn, ResourceTable } from "../resource-table";
import { serviceHref } from "../service-link";
import { DEPLOY_STATUS as STATUS } from "../service-status";
import { StatusIndicator } from "../status-indicator";
import { useFollow } from "../use-follow";
import {
	type ComposeContainer,
	ComposeRuntime,
	containerStatus,
	useComposeHealth,
	useExpandedContainers,
} from "./compose-containers";

const ROUTE = "/dashboard/project/$projectId/environment/$environmentId/";

// Services without a remote server run on the openhost host itself.
const HOST_SERVER = "local";

const typeLabel = (type: EnvironmentService["type"]) =>
	SERVICE_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type;

/**
 * The services table shows compose containers as child rows, so a row is
 * either a service, one of its containers, or a note in place of them.
 */
type Row =
	| { kind: "service"; id: string; service: EnvironmentService }
	| {
			kind: "container";
			id: string;
			parent: EnvironmentService;
			container: ComposeContainer;
	  }
	| { kind: "message"; id: string; parent: EnvironmentService; text: string };

const dash = <Box color="text-status-inactive">-</Box>;
const hostLabel = <Box color="text-status-inactive">This server</Box>;

const serviceOf = (row: Row) =>
	row.kind === "service" ? row.service : undefined;

const serviceColumns = ({
	projectId,
	environmentId,
	health,
	follow,
	onContainerAction,
}: {
	projectId: string;
	environmentId: string;
	health: ReturnType<typeof useComposeHealth>;
	follow: ReturnType<typeof useFollow>;
	onContainerAction: () => void;
}): ResourceColumn<Row>[] => [
	{
		id: "name",
		header: "Name",
		isRowHeader: true,
		sortValue: (r) => serviceOf(r)?.name.toLowerCase(),
		cell: (r) => {
			if (r.kind === "message") {
				return <Box color="text-status-inactive">{r.text}</Box>;
			}
			if (r.kind === "container") {
				const name = r.container.service || r.container.name;
				return (
					<SpaceBetween direction="horizontal" size="xs" alignItems="center">
						<span title={r.container.name}>{name}</span>
						{r.container.image && (
							<Box
								variant="code"
								fontSize="body-s"
								color="text-status-inactive"
							>
								{r.container.image}
							</Box>
						)}
						<ContainerActionsMenu
							container={{ containerId: r.container.containerId, name }}
							serverId={r.parent.serverId ?? undefined}
							serviceId={r.parent.id}
							onActionComplete={onContainerAction}
						/>
					</SpaceBetween>
				);
			}
			return (
				<SpaceBetween direction="horizontal" size="xs" alignItems="center">
					<ServiceTypeIcon type={r.service.type} icon={r.service.icon} />
					<Link
						href={serviceHref(projectId, environmentId, r.service)}
						onFollow={follow}
					>
						{r.service.name}
					</Link>
				</SpaceBetween>
			);
		},
	},
	{
		id: "type",
		header: "Type",
		sortValue: (r) => {
			const s = serviceOf(r);
			return s && typeLabel(s.type);
		},
		cell: (r) => {
			if (r.kind === "service") return typeLabel(r.service.type);
			if (r.kind === "container") {
				return r.parent.compose?.composeType === "stack"
					? "Swarm task"
					: "Container";
			}
			return null;
		},
	},
	{
		id: "status",
		header: "Status",
		sortValue: (r) => {
			const s = serviceOf(r);
			return s && (s.status ? STATUS[s.status].rank : 4);
		},
		cell: (r) => {
			if (r.kind === "message") return null;
			const status =
				r.kind === "container"
					? containerStatus(r.container)
					: r.service.status
						? STATUS[r.service.status]
						: STATUS.idle;
			return (
				<StatusIndicator type={status.type}>{status.label}</StatusIndicator>
			);
		},
	},
	{
		id: "runtime",
		header: "Runtime",
		sortValue: (r) => {
			const s = serviceOf(r);
			const entry = s && health.get(s);
			return entry && entry.total > 0 ? entry.running / entry.total : undefined;
		},
		cell: (r) => {
			if (r.kind === "message") return null;
			if (r.kind === "container") {
				return (
					<Box color="text-status-inactive">{r.container.status || "-"}</Box>
				);
			}
			return r.service.compose ? (
				<ComposeRuntime
					health={health.get(r.service)}
					loading={health.isPending}
				/>
			) : (
				dash
			);
		},
	},
	{
		id: "server",
		header: "Server",
		sortValue: (r) => serviceOf(r)?.serverName ?? "",
		cell: (r) => {
			if (r.kind === "message") return null;
			if (r.kind === "container" && r.parent.compose?.composeType === "stack") {
				const node =
					"node" in r.container && typeof r.container.node === "string"
						? r.container.node
						: undefined;
				return node ?? dash;
			}
			const service = r.kind === "service" ? r.service : r.parent;
			return service.serverName ?? hostLabel;
		},
	},
	{
		id: "description",
		header: "Description",
		defaultHidden: true,
		cell: (r) =>
			r.kind === "service" ? (
				<Box color="text-status-inactive">{r.service.description || "-"}</Box>
			) : null,
	},
	{
		id: "lastDeploy",
		header: "Last deployed",
		sortValue: (r) => serviceOf(r)?.lastDeployDate?.getTime(),
		cell: (r) =>
			r.kind !== "service" ? null : r.service.lastDeployDate ? (
				<DateTooltip date={r.service.lastDeployDate.toISOString()} />
			) : (
				dash
			),
	},
	{
		id: "created",
		header: "Created",
		sortValue: (r) => {
			const s = serviceOf(r);
			return s && new Date(s.createdAt).getTime();
		},
		cell: (r) =>
			r.kind === "service" ? <DateTooltip date={r.service.createdAt} /> : null,
	},
];

export const ConsoleEnvironment = () => {
	const { projectId, environmentId } = useParams({ from: ROUTE });
	const search = useSearch({ from: ROUTE });
	const navigate = useNavigate({ from: ROUTE });
	const follow = useFollow();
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
	const [expandedIds, setExpandedIds] = useState<string[]>([]);
	const [variablesOpen, setVariablesOpen] = useState<
		"environment" | "project" | null
	>(null);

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

	// Selection and expansion belong to one environment; switching starts fresh.
	useEffect(() => {
		setSelectedIds([]);
		setExpandedIds([]);
	}, [environmentId]);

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
			...(hasHost ? [{ value: HOST_SERVER, label: "This server" }] : []),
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
				label: option.label,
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
	const expandedServices = useMemo(
		() => services.filter((s) => expandedIds.includes(s.id)),
		[services, expandedIds],
	);
	const containers = useExpandedContainers(expandedServices);

	// Container state isn't polled; this button is the one way to bring the
	// services, their health and any expanded containers up to date.
	const refreshAll = () => {
		refetch();
		utils.docker.getComposeHealth.invalidate();
		utils.docker.getContainersByAppNameMatch.invalidate();
	};
	const onContainerAction = () => {
		utils.docker.getContainersByAppNameMatch.invalidate();
		utils.docker.getComposeHealth.invalidate();
	};

	const columns = serviceColumns({
		projectId,
		environmentId,
		health,
		follow,
		onContainerAction,
	});

	const rows: Row[] = filtered.map((service) => ({
		kind: "service",
		id: service.id,
		service,
	}));

	const childRows = (row: Row): Row[] => {
		if (row.kind !== "service") return [];
		const parent = row.service;
		const state = containers.get(parent.id);
		const message = (text: string): Row[] => [
			{ kind: "message", id: `${parent.id}:message`, parent, text },
		];
		if (!state || state.status === "pending")
			return message("Loading containers…");
		if (state.status === "error") {
			return message(`Couldn't load the containers for ${parent.name}.`);
		}
		if (state.containers.length === 0) {
			return message(`Nothing is running. Deploy ${parent.name} to start it.`);
		}
		return state.containers.map((container) => ({
			kind: "container",
			id: `${parent.id}:${container.containerId || container.name}`,
			parent,
			container,
		}));
	};

	const canCreate = !!permissions?.service.create;

	return (
		<SpaceBetween size="l">
			<PageHeader
				title={project?.name ?? environment?.project.name}
				description={environment?.description || undefined}
				actions={
					<SpaceBetween direction="horizontal" size="xs">
						<AdvancedEnvironmentSelector
							projectId={projectId}
							currentEnvironmentId={environmentId}
						/>
						<Button onClick={() => setVariablesOpen("environment")}>
							Environment variables
						</Button>
						<Button onClick={() => setVariablesOpen("project")}>
							Project variables
						</Button>
					</SpaceBetween>
				}
			/>
			<EnvironmentVariables
				environmentId={environmentId}
				open={variablesOpen === "environment"}
				onOpenChange={(open) => !open && setVariablesOpen(null)}
			/>
			<ProjectEnvironment
				projectId={projectId}
				open={variablesOpen === "project"}
				onOpenChange={(open) => !open && setVariablesOpen(null)}
			/>
			<ResourceTable<Row>
				tableId="environment-services"
				ariaLabel="Services"
				variant="container"
				header={
					<Header
						counter={isPending ? undefined : `(${services.length})`}
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh services"
									loading={isFetching}
									onClick={refreshAll}
								/>
								<BulkServiceActions
									environmentId={environmentId}
									services={filtered}
									selectedIds={visibleSelectedIds}
									onClearSelection={() => setSelectedIds([])}
									onRefetch={refreshAll}
									label={
										visibleSelectedIds.length > 0
											? `Actions (${visibleSelectedIds.length})`
											: "Actions"
									}
								/>
								{canCreate && (
									<CreateServiceMenu
										projectId={projectId}
										projectName={project?.name}
										environmentId={environmentId}
									/>
								)}
							</SpaceBetween>
						}
					>
						Services
					</Header>
				}
				items={rows}
				columns={columns}
				getRowId={(r) => r.id}
				loading={isPending}
				selection={{
					mode: "multi",
					selectedIds: visibleSelectedIds,
					onChange: setSelectedIds,
				}}
				isItemDisabled={(r) => r.kind !== "service"}
				expandableRows={{
					getItemChildren: childRows,
					isItemExpandable: (r) => r.kind === "service" && !!r.service.compose,
					expandedItems: rows.filter((r) => expandedIds.includes(r.id)),
					onExpandableItemToggle: ({ detail }) =>
						setExpandedIds((ids) =>
							detail.expanded
								? [...ids, detail.item.id]
								: ids.filter((id) => id !== detail.item.id),
						),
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
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="xxs">
								<b>No services</b>
								<Box variant="p" color="inherit">
									Add an application, database or compose stack to this
									environment.
								</Box>
								{canCreate && (
									<CreateServiceMenu
										projectId={projectId}
										projectName={project?.name}
										environmentId={environmentId}
										variant="normal"
									/>
								)}
							</SpaceBetween>
						</Box>
					) : (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="xxs">
								<b>No matching services</b>
								<Box variant="p" color="inherit">
									No services match the current filters.
								</Box>
								<Button onClick={clearFilters}>Clear filters</Button>
							</SpaceBetween>
						</Box>
					)
				}
			/>
		</SpaceBetween>
	);
};
