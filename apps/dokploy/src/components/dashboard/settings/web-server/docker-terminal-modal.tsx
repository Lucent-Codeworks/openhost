import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import type React from "react";
import { lazy, Suspense, useEffect, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";
import { ContainerSelect } from "./show-modal-logs";

const Terminal = lazy(() =>
	import("~/components/dashboard/docker/terminal/docker-terminal").then(
		(e) => ({ default: e.DockerTerminal }),
	),
);

interface Props {
	appName: string;
	children?: React.ReactNode;
	serverId?: string;
	appType?: "stack" | "docker-compose";
	serviceId?: string;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const DockerTerminalModal = ({
	children,
	appName,
	serverId,
	appType,
	serviceId,
	open,
	onOpenChange,
}: Props) => {
	const { data, isPending } = api.docker.getContainersByAppNameMatch.useQuery(
		{
			appName,
			appType,
			serverId,
		},
		{
			enabled: !!appName,
		},
	);

	const [containerId, setContainerId] = useState<string | undefined>();
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [confirmOpen, setConfirmOpen] = useState(false);

	const handleConfirm = () => {
		setConfirmOpen(false);
		setVisible(false);
	};

	useEffect(() => {
		if (data && data?.length > 0) {
			setContainerId(data[0]?.containerId);
		}
	}, [data]);

	const trigger =
		children ?? (open === undefined ? <Button>Terminal</Button> : null);

	return (
		<>
			{trigger && <Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>}
			<Modal
				visible={visible && !confirmOpen}
				// Escape belongs to the shell; any other close asks first so a
				// stray click doesn't kill the session.
				onDismiss={({ detail }) => {
					if (detail.reason !== "keyboard") setConfirmOpen(true);
				}}
				size="max"
				header={
					<Header description="A shell inside one of this service's containers.">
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
				{visible && (
					<SpaceBetween size="l">
						<ContainerSelect
							containers={data}
							loading={isPending}
							value={containerId}
							onChange={setContainerId}
						/>
						<Suspense fallback={<Spinner />}>
							<Terminal
								serverId={serverId || ""}
								id="terminal"
								containerId={containerId || "select-a-container"}
								serviceId={serviceId}
							/>
						</Suspense>
					</SpaceBetween>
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
						onPrimary={handleConfirm}
					/>
				}
			>
				<Box variant="p">The terminal session will end.</Box>
			</Modal>
		</>
	);
};
