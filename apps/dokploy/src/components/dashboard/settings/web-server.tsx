import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { api } from "~/utils/api";
import { ShowDokployActions } from "./servers/actions/show-dokploy-actions";
import { ShowStorageActions } from "./servers/actions/show-storage-actions";
import { ShowTraefikActions } from "./servers/actions/show-traefik-actions";
import { ToggleDockerCleanup } from "./servers/actions/toggle-docker-cleanup";
import { UpdateServer } from "./web-server/update-server";

export const WebServer = () => {
	const { data: webServerSettings } =
		api.settings.getWebServerSettings.useQuery();
	const { data: version } = api.settings.getDokployVersion.useQuery();
	const serverIp = webServerSettings?.serverIp;

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Reload, clean up or update the openhost web server."
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<ShowDokployActions />
							<ShowTraefikActions />
							<ShowStorageActions />
							<UpdateServer />
						</SpaceBetween>
					}
				>
					Web server
				</Header>
			}
		>
			<SpaceBetween size="l">
				<KeyValuePairs
					columns={2}
					items={[
						{
							label: "Server IP",
							value: serverIp ? (
								<CopyToClipboard
									variant="inline"
									textToCopy={serverIp}
									copySuccessText="IP copied"
									copyErrorText="Couldn't copy the IP"
								/>
							) : (
								"-"
							),
						},
						{ label: "Version", value: version ?? "-" },
					]}
				/>
				<ToggleDockerCleanup />
			</SpaceBetween>
		</Container>
	);
};
