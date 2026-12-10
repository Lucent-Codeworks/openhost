import { useCollection } from "@cloudscape-design/collection-hooks";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useMemo, useState } from "react";
import { useFollow } from "~/components/console/use-follow";
import { api, type RouterOutputs } from "~/utils/api";

type DeploymentRow = RouterOutputs["deployment"]["allCentralized"][number];

const STATUS: Record<string, StatusIndicatorProps.Type> = {
	running: "in-progress",
	done: "success",
	error: "error",
	cancelled: "stopped",
};

const STATUS_OPTIONS = [
	{ value: "all", label: "All statuses" },
	{ value: "running", label: "Running" },
	{ value: "done", label: "Done" },
	{ value: "error", label: "Error" },
	{ value: "cancelled", label: "Cancelled" },
];

const TYPE_OPTIONS = [
	{ value: "all", label: "All types" },
	{ value: "application", label: "Application" },
	{ value: "compose", label: "Compose" },
];

const serviceOf = (d: DeploymentRow) => {
	const app = d.application;
	if (app?.environment?.project) {
		const env = app.environment;
		return {
			type: "Application",
			name: app.name,
			project: env.project.name,
			environment: env.name,
			href: `/dashboard/project/${env.project.projectId}/environment/${env.environmentId}/services/application/${app.applicationId}?tab=deployments`,
		};
	}
	const comp = d.compose;
	if (comp?.environment?.project) {
		const env = comp.environment;
		return {
			type: "Compose",
			name: comp.name,
			project: env.project.name,
			environment: env.name,
			href: `/dashboard/project/${env.project.projectId}/environment/${env.environmentId}/services/compose/${comp.composeId}?tab=deployments`,
		};
	}
	return null;
};

const serverOf = (d: DeploymentRow) =>
	d.server?.name ?? d.application?.server?.name ?? d.compose?.server?.name;
const buildServerOf = (d: DeploymentRow) =>
	d.buildServer?.name ?? d.application?.buildServer?.name;

type Row = DeploymentRow & {
	service: ReturnType<typeof serviceOf>;
	serverName: string;
	buildServerName: string;
	searchText: string;
};

export function ShowDeploymentsTable() {
	const follow = useFollow();
	const [status, setStatus] = useState(STATUS_OPTIONS[0]!);
	const [type, setType] = useState(TYPE_OPTIONS[0]!);
	const { data, isLoading } = api.deployment.allCentralized.useQuery(
		undefined,
		{ refetchInterval: 5000 },
	);

	const rows = useMemo<Row[]>(
		() =>
			(data ?? [])
				.filter((d) => status.value === "all" || d.status === status.value)
				.filter(
					(d) =>
						type.value === "all" ||
						(type.value === "application"
							? d.applicationId != null
							: d.composeId != null),
				)
				.map((d) => {
					const service = serviceOf(d);
					const serverName = serverOf(d) ?? "";
					const buildServerName = buildServerOf(d) ?? "";
					return {
						...d,
						service,
						serverName,
						buildServerName,
						searchText: [
							service?.name,
							service?.project,
							service?.environment,
							d.title,
							serverName,
							buildServerName,
						]
							.join(" ")
							.toLowerCase(),
					};
				}),
		[data, status, type],
	);

	const {
		items,
		collectionProps,
		filterProps,
		paginationProps,
		filteredItemsCount,
	} = useCollection(rows, {
		filtering: {
			filteringFunction: (item, text) =>
				item.searchText.includes(text.toLowerCase()),
			empty: (
				<Box textAlign="center" color="inherit" padding="l">
					<b>No deployments</b>
					<Box variant="p" color="inherit">
						Deployments from applications and compose services appear here.
					</Box>
				</Box>
			),
			noMatch: (
				<Box textAlign="center" color="inherit">
					No deployments match the filters.
				</Box>
			),
		},
		sorting: {
			defaultState: {
				sortingColumn: { sortingField: "createdAt" },
				isDescending: true,
			},
		},
		pagination: { pageSize: 50 },
	});

	return (
		<Table
			{...collectionProps}
			variant="container"
			loading={isLoading}
			loadingText="Loading deployments"
			items={items}
			trackBy="deploymentId"
			wrapLines
			header={
				<Header
					counter={`(${rows.length})`}
					description="Every application and compose deployment in one place."
				>
					Deployments
				</Header>
			}
			filter={
				<SpaceBetween direction="horizontal" size="xs">
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Search by service, project, environment or server"
						countText={`${filteredItemsCount ?? 0} matches`}
					/>
					<Select
						selectedOption={status}
						onChange={({ detail }) =>
							setStatus(detail.selectedOption as typeof status)
						}
						options={STATUS_OPTIONS}
					/>
					<Select
						selectedOption={type}
						onChange={({ detail }) =>
							setType(detail.selectedOption as typeof type)
						}
						options={TYPE_OPTIONS}
					/>
				</SpaceBetween>
			}
			pagination={<Pagination {...paginationProps} />}
			columnDefinitions={[
				{
					id: "service",
					header: "Service",
					isRowHeader: true,
					sortingComparator: (a, b) =>
						(a.service?.name ?? "").localeCompare(b.service?.name ?? ""),
					cell: (r) =>
						r.service ? (
							<SpaceBetween direction="horizontal" size="xs">
								<Link href={r.service.href} onFollow={follow}>
									{r.service.name}
								</Link>
								<Badge>{r.service.type}</Badge>
							</SpaceBetween>
						) : (
							"-"
						),
				},
				{
					id: "project",
					header: "Project",
					sortingComparator: (a, b) =>
						(a.service?.project ?? "").localeCompare(b.service?.project ?? ""),
					cell: (r) => r.service?.project ?? "-",
				},
				{
					id: "environment",
					header: "Environment",
					sortingComparator: (a, b) =>
						(a.service?.environment ?? "").localeCompare(
							b.service?.environment ?? "",
						),
					cell: (r) => r.service?.environment ?? "-",
				},
				{
					id: "server",
					header: "Server",
					sortingField: "serverName",
					cell: (r) => (
						<>
							<div>{r.serverName || "-"}</div>
							{r.buildServerName && r.buildServerName !== r.serverName && (
								<Box variant="small" color="text-body-secondary">
									Build: {r.buildServerName}
								</Box>
							)}
						</>
					),
				},
				{
					id: "title",
					header: "Title",
					sortingField: "title",
					cell: (r) => r.title || "-",
				},
				{
					id: "status",
					header: "Status",
					sortingField: "status",
					cell: (r) => {
						const s = r.status ?? "running";
						return (
							<StatusIndicator type={STATUS[s] ?? "info"}>{s}</StatusIndicator>
						);
					},
				},
				{
					id: "createdAt",
					header: "Created",
					sortingField: "createdAt",
					cell: (r) =>
						r.createdAt ? new Date(r.createdAt).toLocaleString() : "-",
				},
			]}
		/>
	);
}
