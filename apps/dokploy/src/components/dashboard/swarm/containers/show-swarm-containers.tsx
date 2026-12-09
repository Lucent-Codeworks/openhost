import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useEffect, useState } from "react";
import { api } from "~/utils/api";
import {
	ClusterLink,
	NoRunningContainers,
	NoServices,
	ServicesError,
	SwarmNotAvailable,
} from "./empty-states";
import { NodeSection } from "./node-section";
import { SummaryCards } from "./summary-cards";
import type { ContainerInfo, ContainerStat, SwarmNode } from "./types";

interface Props {
	serverId?: string;
}

export const ShowSwarmContainers = ({ serverId }: Props) => {
	const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());

	const {
		data: nodes,
		isLoading: nodesLoading,
		isError: nodesError,
		error: nodesErrorDetail,
		refetch: refetchNodes,
	} = api.swarm.getNodes.useQuery({ serverId });

	const {
		data: nodeApps,
		isLoading: appsLoading,
		isError: appsError,
		error: appsErrorDetail,
		refetch: refetchApps,
	} = api.swarm.getNodeApps.useQuery(
		{ serverId },
		{ enabled: !nodesError && nodes !== undefined },
	);

	const applicationList =
		nodeApps && nodeApps.length > 0
			? nodeApps.map((app: { Name: string }) => app.Name)
			: [];

	const {
		data: appDetails,
		isLoading: detailsLoading,
		refetch: refetchDetails,
	} = api.swarm.getAppInfos.useQuery(
		{ appName: applicationList, serverId },
		{ enabled: applicationList.length > 0 },
	);

	const { data: stats, isLoading: statsLoading } =
		api.swarm.getContainerStats.useQuery(
			{ serverId },
			{
				refetchInterval: 5000,
				enabled: applicationList.length > 0 && !nodesError && !appsError,
			},
		);

	const isLoading =
		nodesLoading ||
		appsLoading ||
		(applicationList.length > 0 && detailsLoading);

	const containers: ContainerInfo[] = [];
	if (nodeApps && appDetails) {
		for (const app of nodeApps) {
			const details =
				appDetails?.filter((detail: { Name: string }) =>
					detail.Name.startsWith(`${app.Name}.`),
				) || [];

			if (details.length === 0) {
				containers.push({
					...app,
					CurrentState: "N/A",
					DesiredState: "N/A",
					Error: "",
					Node: "N/A",
					ID: app.ID,
				});
			} else {
				for (const detail of details) {
					containers.push({
						Name: detail.Name,
						Image: detail.Image || app.Image,
						CurrentState: detail.CurrentState,
						DesiredState: detail.DesiredState,
						Error: detail.Error,
						Node: detail.Node,
						Ports: detail.Ports || app.Ports,
						ID: detail.ID,
					});
				}
			}
		}
	}

	const runningContainers = containers.filter(
		(c) =>
			c.Node !== "N/A" &&
			(c.DesiredState === "Running" || c.CurrentState.startsWith("Running")),
	);

	const unscheduledServices = containers.filter((c) => c.Node === "N/A");

	const downNodes = (nodes ?? []).filter(
		(n: SwarmNode) => n.Status !== "Ready" || n.Availability !== "Active",
	);

	const isMultiNode = (nodes?.length ?? 0) > 1;

	const nodeStatusMap = new Map<string, SwarmNode>();
	if (nodes) {
		for (const node of nodes) {
			nodeStatusMap.set(node.Hostname, node);
		}
	}

	const statsMap = new Map<string, ContainerStat>();
	if (stats) {
		for (const stat of stats) {
			statsMap.set(stat.Name, stat);
		}
	}

	const findStatsForContainer = (
		taskName: string,
	): ContainerStat | undefined => {
		for (const [containerName, stat] of statsMap) {
			if (containerName.startsWith(`${taskName}.`)) {
				return stat;
			}
		}
		return undefined;
	};

	useEffect(() => {
		if (runningContainers.length > 0 && expandedNodes.size === 0) {
			const nodeNames = new Set<string>();
			for (const c of runningContainers) {
				if (c.Node) {
					nodeNames.add(c.Node);
				}
			}
			setExpandedNodes(nodeNames);
		}
	}, [runningContainers.length]);

	const toggleNode = (nodeName: string) => {
		setExpandedNodes((prev: Set<string>) => {
			const next = new Set(prev);
			if (next.has(nodeName)) {
				next.delete(nodeName);
			} else {
				next.add(nodeName);
			}
			return next;
		});
	};

	const handleRefresh = () => {
		refetchApps();
		refetchDetails();
	};

	const nodeMap = new Map<string, ContainerInfo[]>();
	for (const c of runningContainers) {
		const nodeName = c.Node || "Unknown";
		if (!nodeMap.has(nodeName)) {
			nodeMap.set(nodeName, []);
		}
		nodeMap.get(nodeName)!.push(c);
	}

	const nodeGroups = [];
	for (const [nodeName, nodeContainers] of nodeMap) {
		nodeGroups.push({
			nodeName,
			containers: nodeContainers,
			nodeStatus: nodeStatusMap.get(nodeName),
		});
	}
	nodeGroups.sort((a, b) => a.nodeName.localeCompare(b.nodeName));

	if (isLoading) {
		return (
			<Box textAlign="center" padding="xxl">
				<StatusIndicator type="loading">Loading containers</StatusIndicator>
			</Box>
		);
	}

	if (nodesError) {
		return (
			<SwarmNotAvailable
				errorMessage={nodesErrorDetail?.message}
				onRetry={() => refetchNodes()}
			/>
		);
	}

	if (!nodesError && nodes === undefined) {
		return (
			<SwarmNotAvailable
				errorMessage="Docker Swarm may not be initialized — docker node ls returned no data."
				onRetry={() => refetchNodes()}
			/>
		);
	}

	const isRealAppsError =
		appsError && !appsErrorDetail?.message?.includes("data is undefined");
	if (isRealAppsError) {
		return (
			<ServicesError
				errorMessage={appsErrorDetail?.message}
				onRetry={() => refetchApps()}
			/>
		);
	}

	if (!nodeApps || nodeApps.length === 0) {
		return (
			<NoServices
				nodeCount={nodes?.length ?? 0}
				onRefresh={() => refetchApps()}
			/>
		);
	}

	if (runningContainers.length === 0) {
		return (
			<NoRunningContainers
				serviceCount={nodeApps.length}
				containers={containers}
				onRefresh={handleRefresh}
			/>
		);
	}

	return (
		<SpaceBetween size="l">
			<Header
				variant="h2"
				description={`Containers across ${nodes?.length ?? 0} swarm node(s)${statsLoading ? "" : ". Metrics refresh every 5 seconds."}`}
				actions={
					<Button iconName="refresh" onClick={handleRefresh}>
						Refresh
					</Button>
				}
			>
				Containers by node
			</Header>

			<SummaryCards
				nodeCount={nodes?.length ?? 0}
				downNodeCount={downNodes.length}
				serviceCount={nodeApps?.length ?? 0}
				unscheduledCount={unscheduledServices.length}
				runningContainerCount={runningContainers.length}
			/>

			{downNodes.length > 0 && (
				<Alert type="error" header={`${downNodes.length} node(s) unavailable`}>
					These nodes aren't ready or have been drained, so containers scheduled
					on them may not be running. Manage them in{" "}
					<ClusterLink>cluster settings</ClusterLink>.
					<ul>
						{downNodes.map((node: SwarmNode) => (
							<li key={node.ID}>
								<strong>{node.Hostname}</strong>: {node.Status},{" "}
								{node.Availability}
								{node.ManagerStatus && ` (${node.ManagerStatus})`}
							</li>
						))}
					</ul>
				</Alert>
			)}

			{isMultiNode && (
				<Alert type="info" header="Metrics come from the manager node">
					CPU, memory and I/O are collected with{" "}
					<Box variant="code">docker stats</Box> on the manager node, so
					containers on worker nodes show "-".
				</Alert>
			)}

			{nodeGroups.map((group) => (
				<NodeSection
					key={group.nodeName}
					group={group}
					isExpanded={expandedNodes.has(group.nodeName)}
					onToggleNode={toggleNode}
					findStatsForContainer={findStatsForContainer}
				/>
			))}

			{unscheduledServices.length > 0 && (
				<Alert
					type="info"
					header={`${unscheduledServices.length} service(s) with no running tasks`}
				>
					These services exist in the swarm but have no running containers. They
					may be scaled to 0 replicas or failing to start.
					<ul>
						{unscheduledServices.map((svc) => (
							<li key={svc.ID}>
								<strong>{svc.Name}</strong>
								{svc.Error?.trim() && ` - ${svc.Error}`}
							</li>
						))}
					</ul>
				</Alert>
			)}
		</SpaceBetween>
	);
};
