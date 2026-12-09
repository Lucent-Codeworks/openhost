import Box from "@cloudscape-design/components/box";
import Checkbox from "@cloudscape-design/components/checkbox";
import Icon from "@cloudscape-design/components/icon";
import Link from "@cloudscape-design/components/link";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import { Layers } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { DEPLOY_STATUS } from "~/components/console/service-status";
import { useFollow } from "~/components/console/use-follow";
import { ServiceTypeIcon } from "~/components/shared/service-type-icon";
import { userName } from "~/components/shared/user-name";
import { pluralize } from "~/lib/utils";
import { api, type RouterOutputs } from "~/utils/api";
import { extractServices, type Services } from "../add-permissions";
import { ProjectAccessDialog } from "./project-access-dialog";

type OrganizationProject =
	RouterOutputs["project"]["allForPermissions"][number];

type TreeService = Services;
interface TreeEnvironment {
	environmentId: string;
	name: string;
	isDefault: boolean;
	assignedTo: string | null;
	services: TreeService[];
}
export interface TreeProject {
	projectId: string;
	name: string;
	assignedTo: string | null;
	environments: TreeEnvironment[];
}

/** Shapes the permissions tree (projects → environments → services) for this view. */
const toProjectTree = (projects: OrganizationProject[]): TreeProject[] =>
	projects.map((project) => ({
		projectId: project.projectId,
		name: project.name,
		assignedTo: project.assignedTo,
		environments: project.environments.map((environment) => ({
			environmentId: environment.environmentId,
			name: environment.name,
			isDefault: environment.isDefault,
			assignedTo: environment.assignedTo,
			services: extractServices(environment).sort((a, b) =>
				a.name.localeCompare(b.name),
			),
		})),
	}));

/** Display names of current organization members, keyed by user id. */
type AssigneeNames = Map<string, string>;

const assigneeLabel = (assignedTo: string | null, names: AssigneeNames) => {
	if (!assignedTo) return "Unassigned";
	return names.get(assignedTo) ?? "Removed user";
};

/** The organization's projects with member names; shared by the Project Assignments card and the remove-user popup. */
export const useProjectTree = (enabled = true) => {
	const { data, isPending } = api.project.allForPermissions.useQuery(
		undefined,
		{ enabled },
	);
	const { data: members, isPending: isMembersPending } = api.user.all.useQuery(
		undefined,
		{ enabled },
	);
	const projects = useMemo(() => toProjectTree(data ?? []), [data]);
	const assigneeNames: AssigneeNames = useMemo(
		() =>
			new Map(
				(members ?? []).map((member) => [
					member.user.id,
					userName(member.user) || member.user.email,
				]),
			),
		[members],
	);
	return {
		projects,
		assigneeNames,
		members: members ?? [],
		isPending: isPending || isMembersPending,
	};
};

export interface Selection {
	projects: Set<string>;
	environments: Set<string>;
	services: Set<string>;
}

export const emptySelection = (): Selection => ({
	projects: new Set(),
	environments: new Set(),
	services: new Set(),
});

export const selectionSize = (selection: Selection) =>
	selection.projects.size +
	selection.environments.size +
	selection.services.size;

interface Match {
	project: (project: TreeProject) => boolean;
	environment: (environment: TreeEnvironment, project: TreeProject) => boolean;
	service: (
		service: TreeService,
		environment: TreeEnvironment,
		project: TreeProject,
	) => boolean;
}

/** Keeps items that match, plus the parents of matching items as context. */
export const filterTree = (projects: TreeProject[], match: Match) =>
	projects.flatMap((project) => {
		const environments = project.environments.flatMap((environment) => {
			const services = environment.services.filter((service) =>
				match.service(service, environment, project),
			);
			return match.environment(environment, project) || services.length > 0
				? [{ ...environment, services }]
				: [];
		});
		return match.project(project) || environments.length > 0
			? [{ ...project, environments }]
			: [];
	});

/** Long lists stay readable: only this many projects are expanded at once. */
const MAX_EXPANDED = 2;

const toggle = (set: Set<string>, id: string, on: boolean) => {
	const next = new Set(set);
	if (on) next.add(id);
	else next.delete(id);
	return next;
};

type Row =
	| { kind: "project"; key: string; project: TreeProject; children: Row[] }
	| {
			kind: "environment";
			key: string;
			project: TreeProject;
			environment: TreeEnvironment;
			children: Row[];
	  }
	| {
			kind: "service";
			key: string;
			project: TreeProject;
			environment: TreeEnvironment;
			service: TreeService;
			children: Row[];
	  };

const toRows = (projects: TreeProject[]): Row[] =>
	projects.map((project) => ({
		kind: "project",
		key: `p:${project.projectId}`,
		project,
		children: project.environments.map((environment) => ({
			kind: "environment",
			key: `e:${environment.environmentId}`,
			project,
			environment,
			children: environment.services.map((service) => ({
				kind: "service",
				key: `s:${service.id}`,
				project,
				environment,
				service,
				children: [],
			})),
		})),
	}));

const rowHref = (row: Row) => {
	const { project } = row;
	if (row.kind === "service") {
		return `/dashboard/project/${project.projectId}/environment/${row.environment.environmentId}/services/${row.service.type}/${row.service.id}`;
	}
	const environment =
		row.kind === "environment"
			? row.environment
			: (project.environments.find((env) => env.isDefault) ??
				project.environments[0]);
	return environment
		? `/dashboard/project/${project.projectId}/environment/${environment.environmentId}`
		: "/dashboard/projects";
};

const rowName = (row: Row) =>
	row.kind === "project"
		? row.project.name
		: row.kind === "environment"
			? row.environment.name
			: row.service.name;

const rowAssignee = (row: Row) =>
	row.kind === "project"
		? row.project.assignedTo
		: row.kind === "environment"
			? row.environment.assignedTo
			: (row.service.assignedTo ?? null);

const RowIcon = ({ row }: { row: Row }) => {
	if (row.kind === "project") return <Icon name="folder" />;
	if (row.kind === "environment") return <Icon svg={<Layers />} />;
	return (
		<span className="inline-flex shrink-0">
			<ServiceTypeIcon type={row.service.type} className="size-4" />
		</span>
	);
};

const NameCell = ({
	row,
	checked,
	selectable,
	onChange,
}: {
	row: Row;
	checked: boolean;
	selectable: boolean;
	onChange: (checked: boolean) => void;
}) => {
	const follow = useFollow();
	const name = rowName(row);
	return (
		<div className="flex min-w-0 items-center gap-2">
			<Checkbox
				checked={checked}
				disabled={!selectable}
				onChange={({ detail }) => onChange(detail.checked)}
				ariaLabel={`Select ${name}`}
			/>
			<RowIcon row={row} />
			<span className="min-w-0 truncate">
				<Link href={rowHref(row)} onFollow={follow}>
					{row.kind === "project" ? <b>{name}</b> : name}
				</Link>
			</span>
		</div>
	);
};

interface Props {
	projects: TreeProject[];
	assigneeNames: AssigneeNames;
	selection: Selection;
	onSelectionChange: (selection: Selection) => void;
	/** Rows that fail this are shown as context only (no checkbox). */
	isSelectable?: (assignedTo: string | null, project: TreeProject) => boolean;
	/** Open every project, e.g. while a search or filter narrows the list. */
	expandAll?: boolean;
	header?: ReactNode;
	filter?: ReactNode;
	empty?: ReactNode;
	loading?: boolean;
	variant?: TableProps.Variant;
}

export const ResourceTree = ({
	projects,
	assigneeNames,
	selection,
	onSelectionChange,
	isSelectable = () => true,
	expandAll = false,
	header,
	filter,
	empty,
	loading,
	variant = "embedded",
}: Props) => {
	const [expanded, setExpanded] = useState<string[]>([]);
	const [collapsedEnvironments, setCollapsedEnvironments] = useState<string[]>(
		[],
	);
	const rows = useMemo(() => toRows(projects), [projects]);

	// Environments start open, so opening a project shows its services at once.
	const expandedItems = rows.flatMap((row) => {
		if (!expandAll && !expanded.includes(row.key)) return [];
		return [
			row,
			...row.children.filter(
				(env) => expandAll || !collapsedEnvironments.includes(env.key),
			),
		];
	});

	const onToggle = (row: Row, open: boolean) => {
		if (expandAll) return;
		if (row.kind === "project") {
			setExpanded((current) =>
				open
					? [...current.filter((key) => key !== row.key), row.key].slice(
							-MAX_EXPANDED,
						)
					: current.filter((key) => key !== row.key),
			);
		} else {
			setCollapsedEnvironments((current) =>
				open ? current.filter((key) => key !== row.key) : [...current, row.key],
			);
		}
	};

	// Ticking a parent ticks or unticks its selectable children; children can
	// still be changed one by one afterwards.
	const setEnvironment = (
		next: Selection,
		project: TreeProject,
		environment: TreeEnvironment,
		on: boolean,
	) => {
		if (isSelectable(environment.assignedTo, project)) {
			next.environments = toggle(
				next.environments,
				environment.environmentId,
				on,
			);
		}
		for (const service of environment.services) {
			if (isSelectable(service.assignedTo ?? null, project)) {
				next.services = toggle(next.services, service.id, on);
			}
		}
	};

	const onCheck = (row: Row, on: boolean) => {
		const next = { ...selection };
		if (row.kind === "project") {
			if (isSelectable(row.project.assignedTo, row.project)) {
				next.projects = toggle(next.projects, row.project.projectId, on);
			}
			for (const environment of row.project.environments) {
				setEnvironment(next, row.project, environment, on);
			}
		} else if (row.kind === "environment") {
			setEnvironment(next, row.project, row.environment, on);
		} else {
			next.services = toggle(selection.services, row.service.id, on);
		}
		onSelectionChange(next);
	};

	const isChecked = (row: Row) =>
		row.kind === "project"
			? selection.projects.has(row.project.projectId)
			: row.kind === "environment"
				? selection.environments.has(row.environment.environmentId)
				: selection.services.has(row.service.id);

	const columns: TableProps.ColumnDefinition<Row>[] = [
		{
			id: "name",
			header: "Name",
			isRowHeader: true,
			cell: (row) => (
				<NameCell
					row={row}
					checked={isChecked(row)}
					selectable={isSelectable(rowAssignee(row), row.project)}
					onChange={(on) => onCheck(row, on)}
				/>
			),
		},
		{
			id: "assignedTo",
			header: "Assigned to",
			cell: (row) => {
				const assignedTo = rowAssignee(row);
				if (!assignedTo)
					return <Box color="text-status-inactive">Unassigned</Box>;
				return (
					assigneeNames.get(assignedTo) ?? (
						<Box color="text-status-inactive">Removed user</Box>
					)
				);
			},
		},
		{
			id: "contents",
			header: "Contents",
			cell: (row) => {
				if (row.kind === "service") return "-";
				if (row.kind === "environment") {
					return pluralize(row.environment.services.length, "service");
				}
				const services = row.project.environments.reduce(
					(total, environment) => total + environment.services.length,
					0,
				);
				return `${pluralize(row.project.environments.length, "environment")}, ${pluralize(services, "service")}`;
			},
		},
		{
			id: "status",
			header: "Status",
			cell: (row) => {
				if (row.kind !== "service") return null;
				const status = DEPLOY_STATUS[row.service.status ?? "idle"];
				return (
					<StatusIndicator type={status.type}>{status.label}</StatusIndicator>
				);
			},
		},
		{
			id: "access",
			header: "Access",
			cell: (row) =>
				row.kind === "project" ? (
					<ProjectAccessDialog
						projectId={row.project.projectId}
						projectName={row.project.name}
					/>
				) : null,
		},
	];

	return (
		<Table
			variant={variant}
			trackBy="key"
			items={rows}
			columnDefinitions={columns}
			header={header}
			filter={filter}
			empty={empty}
			loading={loading}
			loadingText="Loading projects"
			expandableRows={{
				getItemChildren: (row) => row.children,
				isItemExpandable: (row) => row.children.length > 0,
				expandedItems,
				onExpandableItemToggle: ({ detail }) =>
					onToggle(detail.item, detail.expanded),
			}}
		/>
	);
};
