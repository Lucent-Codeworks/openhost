import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";

interface Props {
	onHaveServer: () => void;
	onNeedServer: () => void;
}

export const ServerPathCards = ({ onHaveServer, onNeedServer }: Props) => (
	<ColumnLayout columns={2}>
		<Container
			fitHeight
			header={
				<Header
					variant="h3"
					description="Connect it with one command. About 2 minutes."
				>
					I have a server
				</Header>
			}
		>
			<Button variant="primary" onClick={onHaveServer}>
				Connect my server
			</Button>
		</Container>
		<Container
			fitHeight
			header={
				<Header
					variant="h3"
					description="Get one from Hostinger, Hetzner, Contabo, DigitalOcean or any other provider. About 5 minutes."
				>
					I need a server
				</Header>
			}
		>
			<Button onClick={onNeedServer}>Help me get one</Button>
		</Container>
	</ColumnLayout>
);
