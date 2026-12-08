import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronDown, RotateCw, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ImportProject } from "~/components/dashboard/project/export-import/import-project";
import { HandleProject } from "~/components/dashboard/projects/handle-project";
import {
	countProjectServices,
	ProjectActionItems,
	type ProjectListItem,
} from "~/components/dashboard/projects/project-actions";
import { BreadcrumbSidebar } from "~/components/shared/breadcrumb-sidebar";
import { DateTooltip } from "~/components/shared/date-tooltip";
import { TagBadge } from "~/components/shared/tag-badge";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { api } from "~/utils/api";
import { useDebounce } from "~/utils/hooks/use-debounce";
import { Container } from "../container";
import { FilterBar, type FilterProperty } from "../filter-bar";
import { PageHeader } from "../page-header";
import { type ResourceColumn, ResourceTable } from "../resource-table";
import { StatusIndicator, type StatusType } from "../status-indicator";

// Services without a remote server run on the openhost host itself.
const HOST_SERVER = "local";

type ServiceStatus = "idle" | "running" | "done" | "error" | null | undefined;

const servicesOf = (project: ProjectListItem) =>
	project.environments.flatMap((env) => [
		...env.applications.map((s) => ({
			status: s.applicationStatus as ServiceStatus,
			serverId: s.serverId,
		})),
		...env.compose.map((s) => ({
			status: s.composeStatus as ServiceStatus,
			serverId: s.serverId,
		})),
		...[
			...env.libsql,
			...env.mariadb,
			...env.mongo,
			...env.mysql,
			...env.postgres,
			...env.redis,
		].map((s) => ({
			status: s.applicationStatus as ServiceStatus,
			serverId: s.serverId,
		})),
	]);

const projectStatus = (
	project: ProjectListItem,
): { type: StatusType; label: string; rank: number } => {
	const statuses = servicesOf(project).map((s) => s.status);
	const failed = statuses.filter((s) => s === "error").length;
	if (statuses.length === 0)
		return { type: "stopped", label: "No services", rank: 4 };
	if (failed > 0) return { type: "error", label: `${failed} failed`, rank: 0 };
	if (statuses.includes("running"))
		return { type: "in-progress", label: "Deploying", rank: 1 };
	if (statuses.every((s) => s === "idle" || !s))
		return { type: "stopped", label: "Not deployed", rank: 3 };
	return { type: "success", label: "Deployed", rank: 2 };
};

const defaultEnvironment = (project: ProjectListItem) =>
	project.environments.find((env) => env.isDefault) ?? project.environments[0];

const COLUMNS: ResourceColumn<ProjectListItem>[] = [
	{
		id: "name",
		header: "Name",
		isRowHeader: true,
		sortValue: (p) => p.name.toLowerCase(),
		cell: (p) => {
			const env = defaultEnvironment(p);
			return env ? (
				<Link
					to="/dashboard/project/$projectId/environment/$environmentId"
					params={{ projectId: p.projectId, environmentId: env.environmentId }}
					className="font-semibold text-primary hover:underline"
				>
					{p.name}
				</Link>
			) : (
				<span className="inline-flex items-center gap-1.5 font-semibold">
					{p.name}
					<TriangleAlert
						className="size-4 text-warning"
						aria-label="No environments are available to you in this project"
					/>
				</span>
			);
		},
	},
	{
		id: "status",
		header: "Status",
		sortValue: (p) => projectStatus(p).rank,
		cell: (p) => {
			const status = projectStatus(p);
			return (
				<StatusIndicator type={status.type}>{status.label}</StatusIndicator>
			);
		},
	},
	{
		id: "description",
		header: "Description",
		className: "max-w-xs",
		cell: (p) => (
			<span
				className="line-clamp-1 text-muted-foreground"
				title={p.description ?? ""}
			>
				{p.description || "-"}
			</span>
		),
	},
	{
		id: "environments",
		header: "Environments",
		sortValue: (p) => p.environments.length,
		cell: (p) => p.environments.length,
	},
	{
		id: "services",
		header: "Services",
		sortValue: countProjectServices,
		cell: countProjectServices,
	},
	{
		id: "tags",
		header: "Tags",
		cell: (p) =>
			p.projectTags.length > 0 ? (
				<div className="flex flex-wrap gap-1">
					{p.projectTags.map((pt) => (
						<TagBadge
							key={pt.tag.tagId}
							name={pt.tag.name}
							color={pt.tag.color}
						/>
					))}
				</div>
			) : (
				<span className="text-muted-foreground">-</span>
			),
	},
	{
		id: "created",
		header: "Created",
		sortValue: (p) => new Date(p.createdAt).getTime(),
		cell: (p) => (
			<DateTooltip date={p.createdAt} className="whitespace-nowrap" />
		),
	},
];

export const ConsoleProjects = () => {
	const navigate = useNavigate({ from: "/dashboard/projects" });
	const search = useSearch({ from: "/dashboard/projects" });
	const urlQuery = search.q ?? "";
	const serverFilter = search.serverId ? [search.serverId] : [];

	const {
		data: projects,
		isPending,
		isFetching,
		refetch,
	} = api.project.all.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: auth } = api.user.get.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: tags } = api.tag.all.useQuery();
	const { data: servers } = api.server.withSSHKey.useQuery();
	const canTransfer = auth?.role === "owner" || auth?.role === "admin";
	// Links can outlive the tags they name, so unknown tag ids are ignored.
	const tagFilter = (search.tags ?? []).filter(
		(id) => !tags || tags.some((tag) => tag.tagId === id),
	);

	const [query, setQuery] = useState(urlQuery);
	const debouncedQuery = useDebounce(query, 300);
	const [selectedId, setSelectedId] = useState<string | null>(null);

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

	const setFilters = (patch: { serverId?: string; tags?: string[] }) =>
		navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

	const filtered = useMemo(() => {
		const needle = debouncedQuery.toLowerCase();
		return (projects ?? []).filter((project) => {
			if (
				needle &&
				!project.name.toLowerCase().includes(needle) &&
				!project.description?.toLowerCase().includes(needle)
			) {
				return false;
			}
			if (
				tagFilter.length > 0 &&
				!project.projectTags.some((pt) => tagFilter.includes(pt.tag.tagId))
			) {
				return false;
			}
			if (
				search.serverId &&
				!servicesOf(project).some(
					(s) => (s.serverId ?? HOST_SERVER) === search.serverId,
				)
			) {
				return false;
			}
			return true;
		});
	}, [projects, debouncedQuery, tagFilter, search.serverId]);

	const selected = filtered.find((p) => p.projectId === selectedId) ?? null;

	const properties: FilterProperty[] = [
		{
			key: "server",
			label: "Server",
			value: serverFilter,
			onChange: ([serverId]) => setFilters({ serverId }),
			options: [
				...(isCloud ? [] : [{ value: HOST_SERVER, label: "openhost host" }]),
				...(servers ?? []).map((s) => ({ value: s.serverId, label: s.name })),
			],
		},
		{
			key: "tags",
			label: "Tags",
			multiple: true,
			value: tagFilter,
			onChange: (ids) => setFilters({ tags: ids.length ? ids : undefined }),
			options: (tags ?? []).map((tag) => ({
				value: tag.tagId,
				label: <TagBadge name={tag.name} color={tag.color} />,
			})),
		},
	];

	const clearFilters = () => {
		setQuery("");
		navigate({ search: {}, replace: true });
	};

	const canCreate = !!permissions?.project.create;
	const total = projects?.length ?? 0;

	return (
		<>
			<BreadcrumbSidebar
				list={[{ name: "Projects", href: "/dashboard/projects" }]}
			/>
			<div className="w-full">
				<PageHeader
					title="Projects"
					counter={isPending ? undefined : total}
					description="Group the applications, databases and compose stacks you deploy, with an environment for each stage."
					actions={
						<>
							<Button
								variant="outline"
								size="icon-sm"
								onClick={() => refetch()}
								disabled={isFetching}
								aria-label="Refresh projects"
							>
								<RotateCw className={isFetching ? "animate-spin" : undefined} />
							</Button>
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button variant="outline" size="sm" disabled={!selected}>
										Actions
										<ChevronDown className="opacity-70" />
									</Button>
								</DropdownMenuTrigger>
								{selected && (
									<DropdownMenuContent align="end" className="w-52">
										<DropdownMenuLabel className="truncate font-normal text-muted-foreground">
											{selected.name}
										</DropdownMenuLabel>
										<ProjectActionItems project={selected} />
									</DropdownMenuContent>
								)}
							</DropdownMenu>
							{canCreate && canTransfer && <ImportProject />}
							{canCreate && <HandleProject />}
						</>
					}
				/>
				<Container disableContentPadding>
					<ResourceTable
						tableId="projects"
						ariaLabel="Projects"
						items={filtered}
						columns={COLUMNS}
						getRowId={(p) => p.projectId}
						loading={isPending}
						selection={{
							mode: "single",
							selectedId: selected?.projectId ?? null,
							onChange: setSelectedId,
						}}
						defaultSort={{ columnId: "created", desc: true }}
						filter={
							<FilterBar
								query={query}
								onQueryChange={setQuery}
								placeholder="Find projects"
								properties={properties}
								matchCount={filtered.length}
								totalCount={total}
								onClear={clearFilters}
							/>
						}
						empty={
							total === 0 ? (
								<div className="flex flex-col items-center gap-2">
									<p className="font-bold">No projects</p>
									<p className="text-sm text-muted-foreground">
										Projects hold the services you deploy. Create one to get
										started.
									</p>
									{canCreate && (
										<div className="mt-2">
											<HandleProject />
										</div>
									)}
								</div>
							) : (
								<div className="flex flex-col items-center gap-2">
									<p className="font-bold">No matching projects</p>
									<p className="text-sm text-muted-foreground">
										No projects match the current filters.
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
