import Badge from "@cloudscape-design/components/badge";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { api } from "~/utils/api";
import { ComposeActions } from "./actions";
import { ShowProviderFormCompose } from "./generic/show";

interface Props {
	composeId: string;
}

export const ShowGeneralCompose = ({ composeId }: Props) => {
	const { data } = api.compose.one.useQuery(
		{ composeId },
		{ enabled: !!composeId },
	);

	return (
		<SpaceBetween size="l">
			<Container
				header={
					<Header
						variant="h2"
						description="Deploy, rebuild, start or stop the compose service."
						info={
							data && (
								<Badge>
									{data.composeType === "docker-compose" ? "Compose" : "Stack"}
								</Badge>
							)
						}
					>
						Deploy settings
					</Header>
				}
			>
				<ComposeActions composeId={composeId} />
			</Container>
			<ShowProviderFormCompose composeId={composeId} />
		</SpaceBetween>
	);
};
