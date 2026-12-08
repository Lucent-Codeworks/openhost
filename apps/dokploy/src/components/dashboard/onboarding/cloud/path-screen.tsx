import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { ScreenHeading } from "./screen-heading";
import { ServerPathCards } from "./server-path-cards";

interface Props {
	onHaveServer: () => void;
	onNeedServer: () => void;
	onSkip: () => void;
}

export const PathScreen = ({ onHaveServer, onNeedServer, onSkip }: Props) => (
	<SpaceBetween size="xl">
		<ScreenHeading
			eyebrow="Infrastructure"
			title="Where should openhost deploy your apps?"
		>
			openhost runs your apps on a server you own. Pick what fits you.
		</ScreenHeading>
		<ServerPathCards onHaveServer={onHaveServer} onNeedServer={onNeedServer} />
		<SpaceBetween size="xs">
			<Button onClick={onSkip}>Look around first</Button>
			<Box variant="small" color="text-body-secondary">
				You can explore the dashboard. Nothing can be deployed until a server is
				connected.
			</Box>
		</SpaceBetween>
	</SpaceBetween>
);
