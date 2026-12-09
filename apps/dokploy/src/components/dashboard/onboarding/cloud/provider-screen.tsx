import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { SERVER_REQUIREMENTS } from "~/lib/onboarding";
import { BackLink, ScreenHeading } from "./screen-heading";

const STEPS = [
	"Rent a VPS from any provider, with Ubuntu or Debian.",
	"Open the server's web console, or SSH in as root.",
	"Come back here to get the command that connects it.",
];

interface Props {
	onBack: () => void;
	onContinue: () => void;
}

export const ProviderScreen = ({ onBack, onContinue }: Props) => (
	<SpaceBetween size="xl">
		<SpaceBetween size="s">
			<BackLink onClick={onBack} />
			<ScreenHeading eyebrow="Get a server" title="Get a server.">
				Any VPS with root access works. Create one, then come back here to
				connect it.
			</ScreenHeading>
		</SpaceBetween>
		<Container
			header={
				<Header
					variant="h2"
					description={`Requirements: ${SERVER_REQUIREMENTS.join(" · ")}`}
				>
					What to do
				</Header>
			}
			footer={
				<Box variant="small" color="text-body-secondary">
					Your progress is saved. We'll email you a link back to this step
					within the hour.
				</Box>
			}
		>
			<SpaceBetween size="l">
				<ol className="list-decimal pl-5 space-y-2">
					{STEPS.map((step) => (
						<li key={step}>{step}</li>
					))}
				</ol>
				<Button variant="primary" onClick={onContinue}>
					I have my server, continue
				</Button>
			</SpaceBetween>
		</Container>
	</SpaceBetween>
);
