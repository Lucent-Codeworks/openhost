import { useCollection } from "@cloudscape-design/collection-hooks";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import Pagination from "@cloudscape-design/components/pagination";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import Toggle from "@cloudscape-design/components/toggle";
import { useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { COMPOSE_REDEPLOY_TOAST } from "~/components/dashboard/application/domains/redeploy-hint";
import { api } from "~/utils/api";

const STATUS_OPTIONS = [
	{ value: "all", label: "All statuses" },
	{ value: "enabled", label: "Enabled" },
	{ value: "disabled", label: "Disabled" },
];
const SSL_OPTIONS = [
	{ value: "all", label: "HTTP and HTTPS" },
	{ value: "https", label: "HTTPS only" },
	{ value: "http", label: "HTTP only" },
];

type Option = SelectProps.Option & { value: string };

export const ShowOverviewDomains = () => {
	const follow = useFollow();
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canToggle = permissions?.domain.create ?? false;
	const { data: domains = [], isLoading } = api.overview.domains.useQuery();
	const { data: projects = [] } = api.project.all.useQuery();
	const toggle = api.domain.toggleEnable.useMutation();

	const projectOptions: Option[] = useMemo(
		() => [
			{ value: "all", label: "All projects" },
			...projects.map((p) => ({ value: p.projectId, label: p.name })),
		],
		[projects],
	);
	const portOptions: Option[] = useMemo(
		() => [
			{ value: "all", label: "All ports" },
			...Array.from(
				new Set(domains.flatMap((d) => (d.port === null ? [] : [d.port]))),
			)
				.sort((a, b) => a - b)
				.map((p) => ({ value: String(p), label: String(p) })),
		],
		[domains],
	);
	const [project, setProject] = useState<Option>({
		value: "all",
		label: "All projects",
	});
	const [status, setStatus] = useState<Option>(STATUS_OPTIONS[0]!);
	const [ssl, setSsl] = useState<Option>(SSL_OPTIONS[0]!);
	const [port, setPort] = useState<Option>({
		value: "all",
		label: "All ports",
	});

	const rows = useMemo(
		() =>
			domains.filter(
				(d) =>
					(project.value === "all" || d.projectId === project.value) &&
					(status.value === "all" ||
						(status.value === "enabled") === d.enabled) &&
					(ssl.value === "all" || (ssl.value === "https") === d.https) &&
					(port.value === "all" || d.port === Number(port.value)),
			),
		[domains, project, status, ssl, port],
	);

	const {
		items,
		collectionProps,
		filterProps,
		paginationProps,
		filteredItemsCount,
	} = useCollection(rows, {
		filtering: {
			filteringFunction: (d, text) =>
				[d.host, d.serviceName, d.projectName, d.environmentName]
					.join(" ")
					.toLowerCase()
					.includes(text.toLowerCase()),
			empty: (
				<Box textAlign="center" color="inherit" padding="l">
					No domains match the filters.
				</Box>
			),
			noMatch: (
				<Box textAlign="center" color="inherit">
					No domains match the search.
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

	const onToggle = async (domain: (typeof domains)[number]) => {
		try {
			const result = await toggle.mutateAsync({ domainId: domain.domainId });
			utils.overview.domains.invalidate();
			notify("success", {
				header: result.enabled ? "Domain enabled" : "Domain disabled",
				content: result.requiresRedeploy ? COMPOSE_REDEPLOY_TOAST : undefined,
			});
		} catch {
			notify("error", { header: `Couldn't update ${domain.host}` });
		}
	};

	return (
		<Table
			{...collectionProps}
			variant="container"
			loading={isLoading}
			loadingText="Loading domains"
			items={items}
			trackBy="domainId"
			wrapLines
			header={
				<Header
					counter={`(${rows.length})`}
					description="Every domain routed to your services."
				>
					Domains
				</Header>
			}
			filter={
				<SpaceBetween direction="horizontal" size="xs">
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Search by host or service"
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
						selectedOption={status}
						onChange={({ detail }) =>
							setStatus(detail.selectedOption as Option)
						}
						options={STATUS_OPTIONS}
					/>
					<Select
						selectedOption={ssl}
						onChange={({ detail }) => setSsl(detail.selectedOption as Option)}
						options={SSL_OPTIONS}
					/>
					{portOptions.length > 1 && (
						<Select
							selectedOption={port}
							onChange={({ detail }) =>
								setPort(detail.selectedOption as Option)
							}
							options={portOptions}
						/>
					)}
				</SpaceBetween>
			}
			pagination={<Pagination {...paginationProps} />}
			columnDefinitions={[
				{
					id: "service",
					header: "Service",
					sortingField: "serviceName",
					cell: (d) => (
						<>
							<Link
								href={`/dashboard/project/${d.projectId}/environment/${d.environmentId}/services/${d.serviceOwnerType}/${d.serviceOwnerId}`}
								onFollow={follow}
							>
								{d.serviceName}
							</Link>
							<Box variant="small" color="text-body-secondary">
								{d.projectName} / {d.environmentName}
							</Box>
						</>
					),
				},
				{
					id: "host",
					header: "Host",
					isRowHeader: true,
					sortingField: "host",
					cell: (d) => (
						<Link
							external
							href={`${d.https ? "https" : "http"}://${d.host}${d.path}`}
						>
							{d.host}
						</Link>
					),
				},
				{
					id: "path",
					header: "Path",
					cell: (d) => <span className="font-mono">{d.path || "/"}</span>,
				},
				{
					id: "port",
					header: "Port",
					sortingField: "port",
					cell: (d) => d.port ?? "-",
				},
				{
					id: "entrypoint",
					header: "Entrypoint",
					cell: (d) =>
						d.customEntrypoint ? (
							<span className="font-mono">{d.customEntrypoint}</span>
						) : (
							"-"
						),
				},
				{
					id: "protocol",
					header: "Protocol",
					cell: (d) => (
						<Badge color={d.https ? "green" : "grey"}>
							{d.https ? "HTTPS" : "HTTP"}
						</Badge>
					),
				},
				{
					id: "certificate",
					header: "Certificate",
					cell: (d) => d.certificateType,
				},
				{
					id: "createdAt",
					header: "Created",
					sortingField: "createdAt",
					cell: (d) => new Date(d.createdAt).toLocaleString(),
				},
				{
					id: "status",
					header: "Status",
					cell: (d) =>
						canToggle ? (
							<Toggle
								checked={d.enabled}
								disabled={toggle.isPending}
								onChange={() => onToggle(d)}
								ariaLabel={d.enabled ? "Disable routing" : "Enable routing"}
							>
								{d.enabled ? "Enabled" : "Disabled"}
							</Toggle>
						) : (
							<StatusIndicator type={d.enabled ? "success" : "stopped"}>
								{d.enabled ? "Enabled" : "Disabled"}
							</StatusIndicator>
						),
				},
			]}
		/>
	);
};
