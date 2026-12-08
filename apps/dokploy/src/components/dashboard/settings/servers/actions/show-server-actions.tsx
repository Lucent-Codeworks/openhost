import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { ShowStorageActions } from "./show-storage-actions";
import { ShowTraefikActions } from "./show-traefik-actions";
import { ToggleDockerCleanup } from "./toggle-docker-cleanup";

interface Props {
	serverId: string;
	children?: React.ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const ShowServerActions = ({
	serverId,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const trigger =
		children ?? (open === undefined ? <Button>View actions</Button> : null);

	return (
		<>
			{trigger && <Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				header={
					<Header description="Reload or clean the web server.">
						Web server settings
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						cancelLabel="Close"
					/>
				}
			>
				<SpaceBetween size="l">
					<SpaceBetween direction="horizontal" size="xs">
						<ShowTraefikActions serverId={serverId} />
						<ShowStorageActions serverId={serverId} />
					</SpaceBetween>
					<ToggleDockerCleanup serverId={serverId} />
				</SpaceBetween>
			</Modal>
		</>
	);
};
