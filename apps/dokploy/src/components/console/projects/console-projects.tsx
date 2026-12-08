import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import CollectionPreferences from "@cloudscape-design/components/collection-preferences";
import Header from "@cloudscape-design/components/header";
import Icon from "@cloudscape-design/components/icon";
import Link from "@cloudscape-design/components/link";
import Multiselect from "@cloudscape-design/components/multiselect";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
	countProjectServices,
	type ProjectListItem,
} from "~/components/dashboard/projects/project-actions";
import { api } from "~/utils/api";
import { useDebounce } from "~/utils/hooks/use-debounce";
import { RelativeTime } from "../shared/relative-time";
import { TagLabel } from "../shared/tag-label";
import {
	PAGE_SIZE_OPTIONS,
	useCollectionPreferences,
} from "../shared/use-collection-preferences";
import { useFollow } from "../use-follow";
import { DeleteProjectModal } from "./delete-project-modal";
import { ExportProjectModal } from "./export-project-modal";
import { ImportProjectModal } from "./import-project-modal";
import { ProjectEnvModal } from "./project-env-modal";
import { ProjectFormModal } from "./project-form-modal";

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
): { type: StatusIndicatorProps.Type; label: string; rank: number } => {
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

const by =
	<T,>(value: (p: ProjectListItem) => T) =>
	(a: ProjectListItem, b: ProjectListItem) => {
		const x = value(a);
		const y = value(b);
		return x < y ? -1 : x > y ? 1 : 0;
	};

const NameCell = ({ project }: { project: ProjectListItem }) => {
	const follow = useFollow();
	const env = defaultEnvironment(project);
	if (!env) {
		return (
			<SpaceBetween direction="horizontal" size="xxs" alignItems="center">
				<Box fontWeight="bold">{project.name}</Box>
				<Icon
					name="status-warning"
					variant="warning"
					ariaLabel="No environments are available to you in this project"
				/>
			</SpaceBetween>
		);
	}
	return (
		<Link
			href={`/dashboard/project/${project.projectId}/environment/${env.environmentId}`}
			onFollow={follow}
			fontSize="body-m"
		>
			<b>{project.name}</b>
		</Link>
	);
};

const COLUMNS: TableProps.ColumnDefinition<ProjectListItem>[] = [
	{
		id: "name",
		header: "Name",
		isRowHeader: true,
		sortingComparator: by((p) => p.name.toLowerCase()),
		cell: (p) => <NameCell project={p} />,
	},
	{
		id: "status",
		header: "Status",
		sortingComparator: by((p) => projectStatus(p).rank),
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
		maxWidth: 360,
		cell: (p) => p.description || "-",
	},
	{
		id: "environments",
		header: "Environments",
		sortingComparator: by((p) => p.environments.length),
		cell: (p) => p.environments.length,
	},
	{
		id: "services",
		header: "Services",
		sortingComparator: by(countProjectServices),
		cell: countProjectServices,
	},
	{
		id: "tags",
		header: "Tags",
		cell: (p) =>
			p.projectTags.length > 0 ? (
				<SpaceBetween direction="horizontal" size="xs">
					{p.projectTags.map((pt) => (
						<TagLabel
							key={pt.tag.tagId}
							name={pt.tag.name}
							color={pt.tag.color}
						/>
					))}
				</SpaceBetween>
			) : (
				"-"
			),
	},
	{
		id: "created",
		header: "Created",
		sortingComparator: by((p) => new Date(p.createdAt).getTime()),
		cell: (p) => <RelativeTime date={p.createdAt} />,
	},
];

const DEFAULT_PREFERENCES = {
	pageSize: 25,
	contentDisplay: COLUMNS.map((c) => ({ id: c.id as string, visible: true })),
};

type Dialog =
	| { kind: "create" }
	| { kind: "import" }
	| { kind: "edit" | "env" | "export" | "delete"; project: ProjectListItem }
	| null;

export const ConsoleProjects = () => {
	const navigate = useNavigate({ from: "/dashboard/projects" });
	const search = useSearch({ from: "/dashboard/projects" });
	const urlQuery = search.q ?? "";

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
	const canCreate = !!permissions?.project.create;
	// Links can outlive the tags they name, so unknown tag ids are ignored.
	const tagFilter = (search.tags ?? []).filter(
		(id) => !tags || tags.some((tag) => tag.tagId === id),
	);

	const [query, setQuery] = useState(urlQuery);
	const debouncedQuery = useDebounce(query, 300);
	const [dialog, setDialog] = useState<Dialog>(null);
	const [preferences, setPreferences] = useCollectionPreferences(
		"projects",
		DEFAULT_PREFERENCES,
	);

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

	const clearFilters = () => {
		setQuery("");
		navigate({ search: {}, replace: true });
	};

	// Filters live in the URL so a filtered list can be shared; the collection
	// hook only sorts, paginates and tracks selection.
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

	const total = projects?.length ?? 0;
	const hasFilters = !!(debouncedQuery || search.serverId || tagFilter.length);

	const { items, collectionProps, paginationProps } = useCollection(filtered, {
		sorting: {
			defaultState: {
				sortingColumn: COLUMNS[COLUMNS.length - 1]!,
				isDescending: true,
			},
		},
		pagination: { pageSize: preferences.pageSize },
		selection: { trackBy: "projectId", keepSelection: false },
	});
	const selected = collectionProps.selectedItems?.[0] ?? null;

	const serverOptions = [
		{ value: "", label: "Any server" },
		...(isCloud ? [] : [{ value: HOST_SERVER, label: "openhost host" }]),
		...(servers ?? []).map((s) => ({ value: s.serverId, label: s.name })),
	];
	const tagOptions = (tags ?? []).map((tag) => ({
		value: tag.tagId,
		label: tag.name,
	}));

	const actionItems = [
		{ id: "edit", text: "Edit" },
		...(permissions?.projectEnvVars.read
			? [{ id: "env", text: "Environment variables" }]
			: []),
		...(canTransfer ? [{ id: "export", text: "Export" }] : []),
		...(permissions?.project.delete ? [{ id: "delete", text: "Delete" }] : []),
	];

	return (
		<>
			<Table
				{...collectionProps}
				variant="full-page"
				stickyHeader
				resizableColumns
				trackBy="projectId"
				selectionType="single"
				ariaLabels={{
					selectionGroupLabel: "Project selection",
					itemSelectionLabel: (_, p) => `Select ${p.name}`,
				}}
				items={items}
				loading={isPending}
				loadingText="Loading projects"
				columnDefinitions={COLUMNS}
				columnDisplay={preferences.contentDisplay}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={
							isPending
								? undefined
								: hasFilters
									? `(${filtered.length}/${total})`
									: `(${total})`
						}
						description="Group the applications, databases and compose stacks you deploy, with an environment for each stage."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh projects"
									loading={isFetching && !isPending}
									onClick={() => void refetch()}
								/>
								<ButtonDropdown
									disabled={!selected}
									items={actionItems}
									onItemClick={({ detail }) => {
										if (!selected) return;
										setDialog({
											kind: detail.id as "edit" | "env" | "export" | "delete",
											project: selected,
										});
									}}
								>
									Actions
								</ButtonDropdown>
								{canCreate && canTransfer && (
									<Button onClick={() => setDialog({ kind: "import" })}>
										Import project
									</Button>
								)}
								{canCreate && (
									<Button
										variant="primary"
										onClick={() => setDialog({ kind: "create" })}
									>
										Create project
									</Button>
								)}
							</SpaceBetween>
						}
					>
						Projects
					</Header>
				}
				filter={
					<div className="flex flex-wrap items-start gap-2">
						<div className="min-w-60 flex-1">
							<TextFilter
								filteringText={query}
								onChange={({ detail }) => setQuery(detail.filteringText)}
								filteringPlaceholder="Find projects by name or description"
								filteringAriaLabel="Find projects"
								countText={
									hasFilters
										? `${filtered.length} ${filtered.length === 1 ? "match" : "matches"}`
										: undefined
								}
							/>
						</div>
						<div className="w-52">
							<Select
								selectedOption={
									serverOptions.find(
										(o) => o.value === (search.serverId ?? ""),
									) ?? null
								}
								onChange={({ detail }) =>
									setFilters({
										serverId: detail.selectedOption.value || undefined,
									})
								}
								options={serverOptions}
								ariaLabel="Filter by server"
							/>
						</div>
						<div className="w-60">
							<Multiselect
								selectedOptions={tagOptions.filter((o) =>
									tagFilter.includes(o.value),
								)}
								onChange={({ detail }) => {
									const ids = detail.selectedOptions.flatMap((o) =>
										o.value ? [o.value] : [],
									);
									setFilters({ tags: ids.length ? ids : undefined });
								}}
								options={tagOptions}
								placeholder="Any tag"
								ariaLabel="Filter by tag"
								hideTokens
								empty="No tags"
							/>
						</div>
					</div>
				}
				pagination={<Pagination {...paginationProps} />}
				preferences={
					<CollectionPreferences
						title="Preferences"
						confirmLabel="Confirm"
						cancelLabel="Cancel"
						preferences={preferences}
						onConfirm={({ detail }) => setPreferences(detail)}
						pageSizePreference={{
							title: "Page size",
							options: PAGE_SIZE_OPTIONS,
						}}
						contentDisplayPreference={{
							title: "Column preferences",
							options: COLUMNS.map((c) => ({
								id: c.id as string,
								label: c.header as string,
								alwaysVisible: c.id === "name",
							})),
						}}
					/>
				}
				empty={
					total === 0 ? (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No projects</b>
								<Box variant="p" color="inherit">
									Projects hold the services you deploy. Create one to get
									started.
								</Box>
								{canCreate && (
									<Button onClick={() => setDialog({ kind: "create" })}>
										Create project
									</Button>
								)}
							</SpaceBetween>
						</Box>
					) : (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No matches</b>
								<Box variant="p" color="inherit">
									No projects match the current filters.
								</Box>
								<Button onClick={clearFilters}>Clear filters</Button>
							</SpaceBetween>
						</Box>
					)
				}
			/>
			<ProjectFormModal
				visible={dialog?.kind === "create" || dialog?.kind === "edit"}
				projectId={
					dialog?.kind === "edit" ? dialog.project.projectId : undefined
				}
				onDismiss={() => setDialog(null)}
			/>
			<ImportProjectModal
				visible={dialog?.kind === "import"}
				onDismiss={() => setDialog(null)}
			/>
			<ProjectEnvModal
				projectId={dialog?.kind === "env" ? dialog.project.projectId : null}
				onDismiss={() => setDialog(null)}
			/>
			<ExportProjectModal
				project={dialog?.kind === "export" ? dialog.project : null}
				onDismiss={() => setDialog(null)}
			/>
			<DeleteProjectModal
				project={dialog?.kind === "delete" ? dialog.project : null}
				onDismiss={() => setDialog(null)}
			/>
		</>
	);
};
