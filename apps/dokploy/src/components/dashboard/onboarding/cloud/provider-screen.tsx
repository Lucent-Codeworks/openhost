import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tiles from "@cloudscape-design/components/tiles";
import { SERVER_PROVIDERS, SERVER_REQUIREMENTS } from "~/lib/onboarding";
import { BackLink, ScreenHeading } from "./screen-heading";
import { trackOnboarding } from "./track";

const OTHER = "other";

const STEPS = [
	"Create a server with Ubuntu and at least 2 GB of RAM.",
	"Open the server's web console, or SSH in as root.",
	"Come back here to get the command that connects it.",
];

interface Props {
	provider: string;
	onProviderChange: (provider: string) => void;
	onBack: () => void;
	onContinue: () => void;
}

export const ProviderScreen = ({
	provider,
	onProviderChange,
	onBack,
	onContinue,
}: Props) => {
	const current = SERVER_PROVIDERS.find((item) => item.id === provider);

	return (
		<SpaceBetween size="xl">
			<SpaceBetween size="s">
				<BackLink onClick={onBack} />
				<ScreenHeading eyebrow="Get a server" title="Pick a provider.">
					Any VPS works. These work well, or use your own. Create a server, then
					come back here to connect it.
				</ScreenHeading>
				<Box variant="small" color="text-body-secondary">
					Requirements: {SERVER_REQUIREMENTS.join(" · ")}
				</Box>
			</SpaceBetween>

			<Tiles
				value={provider}
				onChange={({ detail }) => onProviderChange(detail.value)}
				columns={2}
				items={[
					...SERVER_PROVIDERS.map((item) => ({
						value: item.id,
						label: item.name,
						description: item.offer ?? "Low-cost VPS plans",
					})),
					{
						value: OTHER,
						label: "Another provider",
						description:
							"Vultr, Linode, OVHcloud, a home server or any VPS with root access.",
					},
				]}
			/>

			<Container
				header={
					<Header variant="h3">
						{current ? `On ${current.name}` : "On your provider"}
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
					<SpaceBetween direction="horizontal" size="xs">
						<Button variant="primary" onClick={onContinue}>
							I have my server, continue
						</Button>
						{current && (
							<Button
								href={current.url}
								target="_blank"
								iconName="external"
								iconAlign="right"
								onClick={() =>
									trackOnboarding("provider_link_clicked", {
										provider: current.id,
									})
								}
							>
								Open {current.name}
							</Button>
						)}
					</SpaceBetween>
				</SpaceBetween>
			</Container>
		</SpaceBetween>
	);
};
