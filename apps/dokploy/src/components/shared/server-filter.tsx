import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Fragment, type ReactNode } from "react";
import { api } from "~/utils/api";

const LOCAL_SERVER = "dokploy-server";

interface Props {
	children: (serverId?: string) => ReactNode;
}

export const ServerFilter = ({ children }: Props) => {
	const navigate = useNavigate();
	const search = useSearch({ strict: false });
	const { data: servers, isLoading: isLoadingServers } =
		api.server.withSSHKey.useQuery();
	const { data: isCloud, isLoading: isLoadingCloud } =
		api.settings.isCloud.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();

	const queryServerId =
		typeof search.serverId === "string" ? search.serverId : undefined;
	const selectedServer = servers?.find(
		(server) => server.serverId === queryServerId,
	);
	// Cloud has no local server, so fall back to the first remote server.
	const serverId = selectedServer
		? selectedServer.serverId
		: isCloud
			? servers?.[0]?.serverId
			: undefined;

	const setServerId = (value: string) => {
		navigate({
			to: ".",
			search: (prev) => ({
				...prev,
				serverId: value === LOCAL_SERVER ? undefined : value,
			}),
			replace: true,
		});
	};

	if (isLoadingServers || isLoadingCloud) {
		return (
			<Container>
				<StatusIndicator type="loading">Loading servers</StatusIndicator>
			</Container>
		);
	}

	if (isCloud && !servers?.length) {
		return (
			<Container>
				<Box textAlign="center" padding="xxl">
					<SpaceBetween size="s">
						<Box variant="h3">No servers yet</Box>
						<Box color="text-body-secondary">
							{permissions?.server.create
								? "This section works on your remote servers. Add your first server to manage it from here."
								: "This section works on your remote servers. Ask an administrator to add a server to your organization."}
						</Box>
						{permissions?.server.create && (
							<Button
								variant="primary"
								onClick={() => navigate({ to: "/dashboard/settings/servers" })}
							>
								Add server
							</Button>
						)}
					</SpaceBetween>
				</Box>
			</Container>
		);
	}

	const options = [
		...(isCloud
			? []
			: [{ value: LOCAL_SERVER, label: "This server", tags: ["Local"] }]),
		...(servers ?? []).map((server) => ({
			value: server.serverId,
			label: server.name,
			description: server.ipAddress,
		})),
	];

	return (
		<SpaceBetween size="m">
			{!!servers?.length && (
				<div className="flex justify-end">
					<FormField label="Server">
						<div className="min-w-60">
							<Select
								selectedOption={
									options.find((o) => o.value === (serverId ?? LOCAL_SERVER)) ??
									null
								}
								onChange={({ detail }) =>
									setServerId(detail.selectedOption.value ?? LOCAL_SERVER)
								}
								options={options}
								filteringType={options.length > 8 ? "auto" : "none"}
								ariaLabel="Server"
							/>
						</div>
					</FormField>
				</div>
			)}
			<Fragment key={serverId ?? LOCAL_SERVER}>{children(serverId)}</Fragment>
		</SpaceBetween>
	);
};
