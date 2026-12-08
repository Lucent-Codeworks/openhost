import Box from "@cloudscape-design/components/box";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import Spinner from "@cloudscape-design/components/spinner";
import { lazy, Suspense, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";

const Terminal = lazy(() =>
	import("./docker-terminal").then((e) => ({ default: e.DockerTerminal })),
);

interface Props {
	containerId: string;
	serverId?: string;
	serviceId?: string;
	/** Shown in the header so it's clear which container the shell is in. */
	containerName?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const DockerTerminalModal = ({
	containerId,
	serverId,
	serviceId,
	containerName,
	open,
	onOpenChange,
}: Props) => {
	const [confirmOpen, setConfirmOpen] = useState(false);

	return (
		<>
			<Modal
				visible={open && !confirmOpen}
				// Escape belongs to the shell; any other close asks first so a
				// stray click doesn't kill the session.
				onDismiss={({ detail }) => {
					if (detail.reason !== "keyboard") setConfirmOpen(true);
				}}
				size="max"
				header={
					<Header description={containerName ?? containerId}>
						Container terminal
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setConfirmOpen(true)}
						cancelLabel="Close"
					/>
				}
			>
				{open && (
					<Suspense fallback={<Spinner />}>
						<Terminal
							id="terminal"
							containerId={containerId}
							serverId={serverId || ""}
							serviceId={serviceId}
						/>
					</Suspense>
				)}
			</Modal>
			<Modal
				visible={confirmOpen}
				onDismiss={() => setConfirmOpen(false)}
				header="Close the terminal?"
				footer={
					<ModalFooter
						onCancel={() => setConfirmOpen(false)}
						primaryLabel="Close terminal"
						onPrimary={() => {
							setConfirmOpen(false);
							onOpenChange(false);
						}}
					/>
				}
			>
				<Box variant="p">The terminal session will end.</Box>
			</Modal>
		</>
	);
};
