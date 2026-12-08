import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import type { ReactNode } from "react";
import { useFollow } from "~/components/console/use-follow";
import type { ContainerInfo } from "./types";

const CLUSTER_HREF = "/dashboard/docker?tab=swarm&subtab=nodes";

export const ClusterLink = ({ children }: { children: ReactNode }) => {
	const onFollow = useFollow();
	return (
		<Link href={CLUSTER_HREF} onFollow={onFollow}>
			{children}
		</Link>
	);
};

const Code = ({ children }: { children: ReactNode }) => (
	<Box variant="code">{children}</Box>
);

const SwarmGuide = () => (
	<Link
		href="https://docs.docker.com/engine/swarm/"
		external
		variant="primary"
		fontSize="body-s"
	>
		Docker Swarm guide
	</Link>
);

const State = ({
	children,
	action,
	onAction,
}: {
	children: ReactNode;
	action: string;
	onAction: () => void;
}) => (
	<SpaceBetween size="m">
		{children}
		<Button iconName="refresh" onClick={onAction}>
			{action}
		</Button>
	</SpaceBetween>
);

interface RetryProps {
	errorMessage?: string;
	onRetry: () => void;
}

export const SwarmNotAvailable = ({ errorMessage, onRetry }: RetryProps) => (
	<State action="Retry" onAction={onRetry}>
		<Alert type="error" header="Swarm isn't available">
			Couldn't reach Docker Swarm.
			{errorMessage && <Box variant="small">{errorMessage}</Box>}
		</Alert>
		<Box variant="p">
			This view needs Docker Swarm to be initialized and active:
		</Box>
		<ol>
			<li>
				Initialize Swarm on the server: <Code>docker swarm init</Code>
			</li>
			<li>
				Check that it's active: <Code>docker info | grep Swarm</Code>
			</li>
			<li>
				Manage the swarm's nodes in <ClusterLink>cluster settings</ClusterLink>.
			</li>
		</ol>
		<SwarmGuide />
	</State>
);

export const ServicesError = ({ errorMessage, onRetry }: RetryProps) => (
	<State action="Retry" onAction={onRetry}>
		<Alert type="error" header="Couldn't load services">
			Swarm is reachable but listing its services failed.
			{errorMessage && <Box variant="small">{errorMessage}</Box>}
		</Alert>
		<Box variant="p">This could be caused by:</Box>
		<ul>
			<li>Permission issues running Docker commands on the server</li>
			<li>The Docker daemon not responding</li>
			<li>
				Network issues reaching a remote server. Check{" "}
				<ClusterLink>cluster settings</ClusterLink>.
			</li>
		</ul>
	</State>
);

interface NoServicesProps {
	nodeCount: number;
	onRefresh: () => void;
}

export const NoServices = ({ nodeCount, onRefresh }: NoServicesProps) => (
	<State action="Refresh" onAction={onRefresh}>
		<Alert type="info" header="No swarm services">
			Docker Swarm is active with {nodeCount} node(s), but no application
			services are running in it.
		</Alert>
		<Box variant="p">
			This view shows containers deployed as Swarm services. Standalone and
			Docker Compose containers don't appear here. To see containers, make sure
			your applications are:
		</Box>
		<ol>
			<li>
				<strong>Deployed as Swarm services.</strong> Applications deploy to
				Swarm by default. Compose projects need the <Code>Stack</Code> type (not{" "}
				<Code>Docker Compose</Code>) to run as Swarm services.
			</li>
			<li>
				<strong>Using a registry</strong> on multi-node setups. Worker nodes
				pull images from a shared registry; configure one in{" "}
				<ClusterLink>cluster settings</ClusterLink>.
			</li>
			<li>
				<strong>Built and deployed successfully.</strong> Check the deployment
				logs for errors.
			</li>
		</ol>
		<SwarmGuide />
	</State>
);

interface NoRunningContainersProps {
	serviceCount: number;
	containers: ContainerInfo[];
	onRefresh: () => void;
}

export const NoRunningContainers = ({
	serviceCount,
	containers,
	onRefresh,
}: NoRunningContainersProps) => {
	const failing = containers.filter((c) => c.Error?.trim());
	return (
		<State action="Refresh" onAction={onRefresh}>
			<Alert type="warning" header="No running containers">
				Found {serviceCount} service(s) in the swarm, but none have running
				containers.
			</Alert>
			{failing.length > 0 && (
				<Alert type="error" header="Container errors">
					<ul>
						{failing.slice(0, 5).map((c) => (
							<li key={c.ID}>
								<strong>{c.Name}</strong>: {c.Error}
							</li>
						))}
					</ul>
				</Alert>
			)}
			<Box variant="p">This can happen when:</Box>
			<ul>
				<li>Services are scaled to 0 replicas</li>
				<li>Containers fail to start. Check the deployment logs.</li>
				<li>
					Worker nodes can't pull images. Check the{" "}
					<ClusterLink>registry configuration</ClusterLink>.
				</li>
				<li>
					Node constraints prevent scheduling. Check the placement rules in the
					app's cluster settings.
				</li>
			</ul>
			<SwarmGuide />
		</State>
	);
};
