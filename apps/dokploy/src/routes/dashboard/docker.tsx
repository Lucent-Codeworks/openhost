import Tabs from "@cloudscape-design/components/tabs";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ShowDiskUsage } from "~/components/dashboard/docker/disk-usage/show-disk-usage";
import { ShowDockerEvents } from "~/components/dashboard/docker/events/show-docker-events";
import { ShowHealth } from "~/components/dashboard/docker/health/show-health";
import { ShowImages } from "~/components/dashboard/docker/images/show-images";
import { ShowContainers } from "~/components/dashboard/docker/show/show-containers";
import { ShowVolumes } from "~/components/dashboard/docker/volumes/show-volumes";
import { ShowNetworks } from "~/components/dashboard/networks/show-networks";
import { ShowNodes } from "~/components/dashboard/settings/cluster/nodes/show-nodes";
import { ShowSwarmContainers } from "~/components/dashboard/swarm/containers/show-swarm-containers";
import SwarmMonitorCard from "~/components/dashboard/swarm/monitoring-card";
import { ServerFilter } from "~/components/shared/server-filter";
import { api } from "~/utils/api";

const DEFAULT_TAB = "containers";
const DEFAULT_SWARM_TAB = "overview";

export const Route = createFileRoute("/dashboard/docker")({
	validateSearch: (
		search: Record<string, unknown>,
	): { tab?: string; subtab?: string; serverId?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
		subtab: typeof search.subtab === "string" ? search.subtab : undefined,
		serverId: typeof search.serverId === "string" ? search.serverId : undefined,
	}),
	beforeLoad: async ({ context }) => {
		const permissions = await context.trpc.user.getPermissions
			.fetch()
			.catch(() => null);
		if (permissions && !permissions.docker.read) {
			throw redirect({ to: "/" });
		}
	},
	loader: async ({ context }) => {
		await context.trpc.project.all.prefetch();
	},
	component: Dashboard,
});

function Dashboard() {
	const {
		tab: queryTab = DEFAULT_TAB,
		subtab: activeSwarmTab = DEFAULT_SWARM_TAB,
	} = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const { data: permissions } = api.user.getPermissions.useQuery();
	// Host-level diagnostics, so this needs server.read on top of docker.read.
	const canSeeHealth = !!permissions?.docker.read && !!permissions?.server.read;

	const activeTab =
		queryTab === "health" && !canSeeHealth ? DEFAULT_TAB : queryTab;

	const setTab = (value: string) => {
		navigate({
			search: ({ tab: _current, subtab: _subtab, ...prev }) =>
				value === DEFAULT_TAB ? prev : { ...prev, tab: value },
			replace: true,
		});
	};

	const setSwarmTab = (value: string) => {
		navigate({
			search: ({ subtab: _current, ...prev }) =>
				value === DEFAULT_SWARM_TAB ? prev : { ...prev, subtab: value },
			replace: true,
		});
	};

	const swarmTabs = (serverId?: string) => (
		<Tabs
			activeTabId={activeSwarmTab}
			onChange={({ detail }) => setSwarmTab(detail.activeTabId)}
			tabs={[
				{
					id: "overview",
					label: "Overview",
					content: <SwarmMonitorCard serverId={serverId} />,
				},
				{
					id: "containers",
					label: "Containers",
					content: <ShowSwarmContainers serverId={serverId} />,
				},
				{
					id: "nodes",
					label: "Nodes",
					content: <ShowNodes serverId={serverId} />,
				},
			]}
		/>
	);

	return (
		<ServerFilter>
			{(serverId) => (
				<Tabs
					activeTabId={activeTab}
					onChange={({ detail }) => setTab(detail.activeTabId)}
					tabs={[
						{
							id: "containers",
							label: "Containers",
							content: <ShowContainers serverId={serverId} />,
						},
						{ id: "swarm", label: "Swarm", content: swarmTabs(serverId) },
						{
							id: "images",
							label: "Images",
							content: <ShowImages serverId={serverId} />,
						},
						{
							id: "volumes",
							label: "Volumes",
							content: <ShowVolumes serverId={serverId} />,
						},
						{
							id: "networks",
							label: "Networks",
							content: <ShowNetworks serverId={serverId} />,
						},
						{
							id: "events",
							label: "Events",
							content: <ShowDockerEvents serverId={serverId} />,
						},
						{
							id: "disk-usage",
							label: "Disk usage",
							content: <ShowDiskUsage serverId={serverId} />,
						},
						...(canSeeHealth
							? [
									{
										id: "health",
										label: "Health",
										content: <ShowHealth serverId={serverId} />,
									},
								]
							: []),
					]}
				/>
			)}
		</ServerFilter>
	);
}
