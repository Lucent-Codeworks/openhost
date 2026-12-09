import Box from "@cloudscape-design/components/box";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";
import { UpdateTraefikConfig } from "./update-traefik-config";

interface Props {
	applicationId: string;
}

export const ShowTraefikConfig = ({ applicationId }: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canRead = permissions?.traefikFiles.read ?? false;
	const { data, isPending } = api.application.readTraefikConfig.useQuery(
		{ applicationId },
		{ enabled: !!applicationId && canRead },
	);

	if (!canRead) return null;

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Rarely needed. A mistake here can break Traefik and your application."
					actions={
						data && <UpdateTraefikConfig applicationId={applicationId} />
					}
				>
					Traefik
				</Header>
			}
		>
			{isPending ? (
				<StatusIndicator type="loading">Loading</StatusIndicator>
			) : !data ? (
				<Box textAlign="center" color="text-body-secondary" padding="l">
					No Traefik config detected
				</Box>
			) : (
				<div className="max-h-140 min-h-40 overflow-y-auto">
					<CodeEditor
						lineWrapping
						value={data || "Empty"}
						disabled
						className="font-mono"
					/>
				</div>
			)}
		</Container>
	);
};
