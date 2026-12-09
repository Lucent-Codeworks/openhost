import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import Pagination from "@cloudscape-design/components/pagination";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import type { OverviewServiceType } from "@dokploy/server/services/overview-shared";
import { useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

const TYPE_LABELS = {
	application: "Application",
	postgres: "PostgreSQL",
	mariadb: "MariaDB",
	mongo: "MongoDB",
	mysql: "MySQL",
	redis: "Redis",
	compose: "Compose",
	libsql: "libSQL",
} satisfies Record<OverviewServiceType, string>;

// "done" is the steady live state; "running" only holds mid-deploy, so they're relabeled to match what users expect.
const STATUS: Record<
	string,
	{ type: StatusIndicatorProps.Type; label: string }
> = {
	running: { type: "in-progress", label: "Deploying" },
	idle: { type: "stopped", label: "Idle" },
	done: { type: "success", label: "Running" },
	error: { type: "error", label: "Error" },
};

// libsql has no deploy/stop actions, same as the environment page.
const idKeyByType: Record<string, string> = {
	application: "applicationId",
	compose: "composeId",
	postgres: "postgresId",
	mysql: "mysqlId",
	mariadb: "mariadbId",
	redis: "redisId",
	mongo: "mongoId",
};

type Option = SelectProps.Option & { value: string };
const all = (label: string): Option => ({ value: "all", label });
const LOCAL = "local";

const time = (d?: string | Date | null) => (d ? new Date(d).getTime() : 0);

export const ShowOverviewServices = () => {
	const follow = useFollow();
	const utils = api.useUtils();
	const { data: services = [], isLoading } = api.overview.services.useQuery();
	const { data: projects = [] } = api.project.all.useQuery();
	const [project, setProject] = useState(all("All projects"));
	const [type, setType] = useState(all("All types"));
	const [status, setStatus] = useState(all("All statuses"));
	const [server, setServer] = useState(all("All servers"));
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"deploy" | "stop" | null>(null);

	const applicationActions = {
		deploy: api.application.deploy.useMutation(),
		stop: api.application.stop.useMutation(),
	};
	const composeActions = {
		deploy: api.compose.deploy.useMutation(),
		stop: api.compose.stop.useMutation(),
	};
	const postgresActions = {
		deploy: api.postgres.deploy.useMutation(),
		stop: api.postgres.stop.useMutation(),
	};
	const mysqlActions = {
		deploy: api.mysql.deploy.useMutation(),
		stop: api.mysql.stop.useMutation(),
	};
	const mariadbActions = {
		deploy: api.mariadb.deploy.useMutation(),
		stop: api.mariadb.stop.useMutation(),
	};
	const redisActions = {
		deploy: api.redis.deploy.useMutation(),
		stop: api.redis.stop.useMutation(),
	};
	const mongoActions = {
		deploy: api.mongo.deploy.useMutation(),
		stop: api.mongo.stop.useMutation(),
	};

	const actionsByType: Record<
		string,
		{
			deploy: { mutateAsync: (input: any) => Promise<unknown> };
			stop: { mutateAsync: (input: any) => Promise<unknown> };
		}
	> = {
		application: applicationActions,
		compose: composeActions,
		postgres: postgresActions,
		mysql: mysqlActions,
		mariadb: mariadbActions,
		redis: redisActions,
		mongo: mongoActions,
	};

	type Service = (typeof services)[number];

	const runAction = async (service: Service, action: "deploy" | "stop") => {
		const actions = actionsByType[service.type];
		const idKey = idKeyByType[service.type];
		if (!actions || !idKey) return;
		try {
			await actions[action].mutateAsync({ [idKey]: service.id });
			utils.overview.services.invalidate();
			notify("success", {
				header:
					action === "deploy"
						? `${service.name} queued for deployment`
						: `${service.name} stopped`,
			});
		} catch (error) {
			notify("error", {
				header: `Couldn't ${action} ${service.name}`,
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	const projectOptions = useMemo(
		() => [
			all("All projects"),
			...projects.map((p) => ({ value: p.projectId, label: p.name })),
		],
		[projects],
	);
	const serverOptions = useMemo(() => {
		const map = new Map<string, string>();
		for (const s of services)
			if (s.serverId && s.serverName) map.set(s.serverId, s.serverName);
		return [
			all("All servers"),
			...(services.some((s) => !s.serverId)
				? [{ value: LOCAL, label: "This server" }]
				: []),
			...Array.from(map, ([value, label]) => ({ value, label })),
		];
	}, [services]);

	const rows = useMemo(
		() =>
			services.filter(
				(s) =>
					(project.value === "all" || s.projectId === project.value) &&
					(type.value === "all" || s.type === type.value) &&
					(status.value === "all" || s.status === status.value) &&
					(server.value === "all" ||
						(server.value === LOCAL
							? !s.serverId
							: s.serverId === server.value)),
			),
		[services, project, type, status, server],
	);

	const {
		items,
		collectionProps,
		filterProps,
		paginationProps,
		filteredItemsCount,
	} = useCollection(rows, {
		filtering: {
			filteringFunction: (s, text) =>
				s.name.toLowerCase().includes(text.toLowerCase()),
			empty: (
				<Box textAlign="center" color="inherit" padding="l">
					No services match the filters.
				</Box>
			),
			noMatch: (
				<Box textAlign="center" color="inherit">
					No services match the search.
				</Box>
			),
		},
		sorting: {
			defaultState: {
				sortingColumn: {
					sortingComparator: (a, b) =>
						time(a.lastDeployAt) - time(b.lastDeployAt),
				},
				isDescending: true,
			},
		},
		pagination: { pageSize: 50 },
	});

	const selected = services.find((s) => s.id === selectedId);
	const canAct = !!selected && selected.type in actionsByType;

	return (
		<>
			<Table
				{...collectionProps}
				variant="container"
				loading={isLoading}
				loadingText="Loading services"
				items={items}
				trackBy="id"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.id ?? null)
				}
				header={
					<Header
						counter={`(${rows.length})`}
						description="Every service across your projects."
						actions={
							<ButtonDropdown
								disabled={!canAct}
								items={[
									{ id: "deploy", text: "Deploy" },
									{ id: "stop", text: "Stop" },
								]}
								onItemClick={({ detail }) =>
									setDialog(detail.id as "deploy" | "stop")
								}
							>
								Actions
							</ButtonDropdown>
						}
					>
						Services
					</Header>
				}
				filter={
					<SpaceBetween direction="horizontal" size="xs">
						<TextFilter
							{...filterProps}
							filteringPlaceholder="Search services"
							countText={`${filteredItemsCount ?? 0} matches`}
						/>
						<Select
							selectedOption={project}
							onChange={({ detail }) =>
								setProject(detail.selectedOption as Option)
							}
							options={projectOptions}
							filteringType="auto"
						/>
						<Select
							selectedOption={type}
							onChange={({ detail }) =>
								setType(detail.selectedOption as Option)
							}
							options={[
								all("All types"),
								...Object.entries(TYPE_LABELS).map(([value, label]) => ({
									value,
									label,
								})),
							]}
						/>
						<Select
							selectedOption={status}
							onChange={({ detail }) =>
								setStatus(detail.selectedOption as Option)
							}
							options={[
								all("All statuses"),
								...Object.entries(STATUS).map(([value, s]) => ({
									value,
									label: s.label,
								})),
							]}
						/>
						{serverOptions.length > 1 && (
							<Select
								selectedOption={server}
								onChange={({ detail }) =>
									setServer(detail.selectedOption as Option)
								}
								options={serverOptions}
							/>
						)}
					</SpaceBetween>
				}
				pagination={<Pagination {...paginationProps} />}
				columnDefinitions={[
					{
						id: "name",
						header: "Service",
						isRowHeader: true,
						sortingField: "name",
						cell: (s) => (
							<>
								<Link
									href={`/dashboard/project/${s.projectId}/environment/${s.environmentId}/services/${s.type}/${s.id}`}
									onFollow={follow}
								>
									{s.name}
								</Link>
								<Box variant="small" color="text-body-secondary">
									{s.projectName} / {s.environmentName}
								</Box>
							</>
						),
					},
					{
						id: "type",
						header: "Type",
						sortingField: "type",
						cell: (s) => TYPE_LABELS[s.type],
					},
					{
						id: "status",
						header: "Status",
						sortingField: "status",
						cell: (s) => {
							const st = STATUS[s.status ?? ""];
							return st ? (
								<StatusIndicator type={st.type}>{st.label}</StatusIndicator>
							) : (
								(s.status ?? "-")
							);
						},
					},
					{
						id: "server",
						header: "Server",
						cell: (s) => s.serverName ?? "This server",
					},
					{
						id: "createdAt",
						header: "Created",
						sortingComparator: (a, b) => time(a.createdAt) - time(b.createdAt),
						cell: (s) => new Date(s.createdAt).toLocaleString(),
					},
					{
						id: "lastDeploy",
						header: "Last deploy",
						sortingComparator: (a, b) =>
							time(a.lastDeployAt) - time(b.lastDeployAt),
						cell: (s) =>
							s.lastDeployAt ? new Date(s.lastDeployAt).toLocaleString() : "-",
					},
				]}
			/>
			{selected && (
				<DialogAction
					open={dialog !== null}
					onOpenChange={(o) => !o && setDialog(null)}
					title={dialog === "stop" ? "Stop service?" : "Deploy service?"}
					confirmLabel={dialog === "stop" ? "Stop" : "Deploy"}
					description={
						dialog === "stop"
							? `Stop ${selected.name}?`
							: `Deploy ${selected.name}?`
					}
					onClick={() => runAction(selected, dialog ?? "deploy")}
				/>
			)}
		</>
	);
};
