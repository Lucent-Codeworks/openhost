import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useState } from "react";
import { api } from "~/utils/api";
import { statusItem } from "./gpu-support";

interface Props {
	serverId: string;
}

const installed = (check?: { enabled?: boolean; version?: string }) =>
	check?.enabled ? `Installed: ${check.version}` : undefined;

export const ValidateServer = ({ serverId }: Props) => {
	const [isRefreshing, setIsRefreshing] = useState(false);
	const { data, refetch, error, isPending, isError } =
		api.server.validate.useQuery(
			{ serverId },
			{
				enabled: !!serverId,
			},
		);
	const { data: server } = api.server.one.useQuery(
		{ serverId },
		{
			enabled: !!serverId,
		},
	);
	const isBuildServer = server?.serverType === "build";

	const items = [
		statusItem({
			label: "Docker",
			isEnabled: data?.docker?.enabled,
			description: installed(data?.docker),
		}),
		...(isBuildServer
			? []
			: [
					statusItem({
						label: "RClone",
						isEnabled: data?.rclone?.enabled,
						description: installed(data?.rclone),
					}),
				]),
		statusItem({
			label: "Nixpacks",
			isEnabled: data?.nixpacks?.enabled,
			description: installed(data?.nixpacks),
		}),
		statusItem({
			label: "Buildpacks",
			isEnabled: data?.buildpacks?.enabled,
			description: installed(data?.buildpacks),
		}),
		statusItem({
			label: "Railpack",
			isEnabled: data?.railpack?.enabled,
			description: installed(data?.railpack),
		}),
		...(isBuildServer
			? []
			: [
					statusItem({
						label: "Docker Swarm",
						isEnabled: data?.isSwarmInstalled,
						description: data?.isSwarmInstalled
							? "Initialized"
							: "Not initialized",
					}),
					statusItem({
						label: "openhost network",
						isEnabled: data?.isDokployNetworkInstalled,
						description: data?.isDokployNetworkInstalled
							? "Created"
							: "Not created",
					}),
					statusItem({
						label: "Traefik",
						isEnabled: data?.traefik?.enabled,
						description: installed(data?.traefik),
					}),
				]),
		statusItem({
			label: "Main directory",
			isEnabled: data?.isMainDirectoryInstalled,
			description: data?.isMainDirectoryInstalled ? "Created" : "Not created",
		}),
		statusItem({
			label: "Privilege mode",
			isEnabled:
				data?.privilegeMode === "root" || data?.privilegeMode === "sudo",
			description:
				data?.privilegeMode === "root"
					? "Running as root"
					: data?.privilegeMode === "sudo"
						? "Running with sudo"
						: "No sudo access (required for non-root)",
		}),
		statusItem({
			label: "Docker group",
			isEnabled: data?.dockerGroupMember,
			description: data?.dockerGroupMember
				? "User is in the docker group"
				: "User is not in the docker group",
		}),
	];

	return (
		<Container
			header={
				<Header
					variant="h2"
					description={
						isBuildServer
							? "Check that your build server is configured and ready."
							: "Check that your server is ready for deployments."
					}
					actions={
						<Button
							iconName="refresh"
							loading={isRefreshing}
							onClick={async () => {
								setIsRefreshing(true);
								await refetch();
								setIsRefreshing(false);
							}}
						>
							Refresh
						</Button>
					}
				>
					Setup validation
				</Header>
			}
		>
			<SpaceBetween size="l">
				{isError && (
					<Alert type="error" header="Couldn't validate the server">
						{error.message}
					</Alert>
				)}
				{isPending ? (
					<StatusIndicator type="loading">
						Checking the server configuration
					</StatusIndicator>
				) : (
					<KeyValuePairs columns={3} items={items} />
				)}
			</SpaceBetween>
		</Container>
	);
};
