import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tabs from "@cloudscape-design/components/tabs";
import { useState } from "react";
import { AlertBlock } from "~/components/shared/alert-block";
import { AddManager } from "./manager/add-manager";
import { AddWorker } from "./workers/add-worker";

interface Props {
	serverId?: string;
}

export const AddNode = ({ serverId }: Props) => {
	const [visible, setVisible] = useState(false);

	return (
		<>
			<Button variant="primary" onClick={() => setVisible(true)}>
				Add node
			</Button>
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="large"
				header="Add node"
			>
				<SpaceBetween size="l">
					<Box>
						Add a server to this Docker Swarm cluster. Read up on{" "}
						<Link external href="https://docs.docker.com/engine/swarm/">
							Docker Swarm
						</Link>{" "}
						and its{" "}
						<Link
							external
							href="https://docs.docker.com/engine/swarm/how-swarm-mode-works/nodes/"
						>
							node architecture
						</Link>{" "}
						first.
					</Box>
					<AlertBlock type="warning">
						The new node must use the same CPU architecture as the existing
						ones.
					</AlertBlock>
					{visible && (
						<Tabs
							tabs={[
								{
									id: "worker",
									label: "Worker",
									content: <AddWorker serverId={serverId} />,
								},
								{
									id: "manager",
									label: "Manager",
									content: <AddManager serverId={serverId} />,
								},
							]}
						/>
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};
