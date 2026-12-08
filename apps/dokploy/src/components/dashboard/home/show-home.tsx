import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { formatDistanceToNow } from "date-fns";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { serviceHref } from "~/components/console/service-link";
import { DEPLOY_STATUS } from "~/components/console/service-status";
import { StatusIndicator } from "~/components/console/status-indicator";
import { useFollow } from "~/components/console/use-follow";
import { api } from "~/utils/api";

type DeploymentStatus = "idle" | "running" | "done" | "error";

// The centralized deployments query returns a loose union; only the
// fields read here matter.
function getServiceInfo(d: any) {
	const app = d.application;
	const comp = d.compose;
	const serverName: string =
		d.server?.name ?? app?.server?.name ?? comp?.server?.name ?? "This server";
	if (app?.environment?.project && app.environment) {
		return {
			name: app.name as string,
			environment: app.environment.name as string,
			projectName: app.environment.project.name as string,
			serverName,
			href: serviceHref(
				app.environment.project.projectId,
				app.environment.environmentId,
				{ id: app.applicationId, type: "application" },
			),
		};
	}
	if (comp?.environment?.project && comp.environment) {
		return {
			name: comp.name as string,
			environment: comp.environment.name as string,
			projectName: comp.environment.project.name as string,
			serverName,
			href: serviceHref(
				comp.environment.project.projectId,
				comp.environment.environmentId,
				{ id: comp.composeId, type: "compose" },
			),
		};
	}
	return null;
}

const Stat = ({
	label,
	value,
	detail,
}: {
	label: string;
	value: ReactNode;
	detail?: ReactNode;
}) => (
	<Container fitHeight>
		<Box variant="awsui-key-label">{label}</Box>
		<Box variant="awsui-value-large">{value}</Box>
		{detail && <Box color="text-body-secondary">{detail}</Box>}
	</Container>
);

export const ShowHome = () => {
	const follow = useFollow();
	const { data: auth } = api.user.get.useQuery();
	const { data: homeStats } = api.project.homeStats.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canReadDeployments = !!permissions?.deployment.read;
	const canReadLogs = !!permissions?.logs.read;
	const { data: deployments } = api.deployment.allCentralized.useQuery(
		undefined,
		{
			enabled: canReadDeployments,
			refetchInterval: 10000,
		},
	);

	const firstName = auth?.user?.firstName?.trim();

	const totals = homeStats ?? {
		projects: 0,
		environments: 0,
		applications: 0,
		compose: 0,
		databases: 0,
		services: 0,
	};
	const statusBreakdown = homeStats?.status ?? {
		running: 0,
		error: 0,
		idle: 0,
	};

	const recentDeployments = useMemo(() => {
		if (!deployments) return [];
		return [...deployments]
			.sort(
				(a, b) =>
					new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
			)
			.slice(0, 10);
	}, [deployments]);

	const deployStats = useMemo(() => {
		const now = Date.now();
		const weekMs = 7 * 24 * 60 * 60 * 1000;
		const lastStart = now - weekMs;
		const prevStart = now - 2 * weekMs;

		const last: NonNullable<typeof deployments> = [];
		const prev: NonNullable<typeof deployments> = [];
		for (const d of deployments ?? []) {
			const t = new Date(d.createdAt).getTime();
			if (t >= lastStart) last.push(d);
			else if (t >= prevStart) prev.push(d);
		}

		const lastCount = last.length;
		const prevCount = prev.length;
		let delta: string | undefined;
		if (prevCount > 0) {
			const pct = Math.round(((lastCount - prevCount) / prevCount) * 100);
			delta = `${pct >= 0 ? "+" : ""}${pct}% vs prev 7d`;
		} else if (lastCount > 0) {
			delta = "no prior data";
		} else {
			delta = "no activity yet";
		}

		return { value: String(lastCount), delta };
	}, [deployments]);

	const rows = recentDeployments.flatMap((d) => {
		const info = getServiceInfo(d);
		return info ? [{ deployment: d, info }] : [];
	});
	return (
		<SpaceBetween size="l">
			<Header
				variant="h1"
				actions={
					<Button
						href="/dashboard/projects"
						onFollow={follow}
						variant="primary"
					>
						Go to projects
					</Button>
				}
			>
				{firstName ? `Welcome back, ${firstName}` : "Welcome back"}
			</Header>
			<ColumnLayout columns={4}>
				<Stat
					label="Projects"
					value={
						<Link
							href="/dashboard/projects"
							onFollow={follow}
							variant="awsui-value-large"
						>
							{totals.projects}
						</Link>
					}
					detail={`${totals.environments} ${totals.environments === 1 ? "environment" : "environments"}`}
				/>
				<Stat
					label="Services"
					value={totals.services}
					detail={`${totals.applications} apps · ${totals.compose} compose · ${totals.databases} databases`}
				/>
				<Stat
					label="Deploys in the last 7 days"
					value={deployStats.value}
					detail={deployStats.delta}
				/>
				<Container fitHeight>
					<Box variant="awsui-key-label">Status</Box>
					<SpaceBetween size="xxs">
						<StatusIndicator type="success">
							{statusBreakdown.running} running
						</StatusIndicator>
						<StatusIndicator type="error">
							{statusBreakdown.error} errored
						</StatusIndicator>
						<StatusIndicator type="stopped">
							{statusBreakdown.idle} idle
						</StatusIndicator>
					</SpaceBetween>
				</Container>
			</ColumnLayout>
			<Table
				variant="container"
				header={
					<Header
						actions={
							canReadDeployments && (
								<Button
									href="/dashboard/overview?tab=deployments"
									onFollow={follow}
								>
									View all
								</Button>
							)
						}
					>
						Recent deployments
					</Header>
				}
				items={canReadDeployments ? rows : []}
				trackBy={(r) => r.deployment.deploymentId}
				loading={canReadDeployments && !deployments}
				loadingText="Loading deployments"
				columnDefinitions={[
					{
						id: "service",
						header: "Service",
						isRowHeader: true,
						cell: ({ info }) => (
							<Link href={info.href} onFollow={follow}>
								{info.name}
							</Link>
						),
					},
					{
						id: "project",
						header: "Project",
						cell: ({ info }) => `${info.projectName} / ${info.environment}`,
					},
					{
						id: "status",
						header: "Status",
						cell: ({ deployment }) => {
							const status =
								DEPLOY_STATUS[
									(deployment.status ?? "idle") as DeploymentStatus
								];
							return (
								<StatusIndicator type={status.type}>
									{status.label}
								</StatusIndicator>
							);
						},
					},
					{
						id: "server",
						header: "Server",
						cell: ({ info }) => info.serverName,
					},
					{
						id: "when",
						header: "Started",
						cell: ({ deployment }) =>
							formatDistanceToNow(new Date(deployment.createdAt), {
								addSuffix: true,
							}),
					},
					...(canReadLogs
						? [
								{
									id: "logs",
									header: "",
									cell: ({ info }: (typeof rows)[number]) => (
										<Link href={`${info.href}?tab=logs`} onFollow={follow}>
											Logs
										</Link>
									),
								},
							]
						: []),
				]}
				empty={
					<Box textAlign="center" color="text-status-inactive">
						{canReadDeployments
							? "No deployments yet."
							: "You don't have permission to view deployments."}
					</Box>
				}
			/>
		</SpaceBetween>
	);
};
