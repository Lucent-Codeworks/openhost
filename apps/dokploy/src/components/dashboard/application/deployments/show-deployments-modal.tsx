import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import { type ReactNode, useState } from "react";
import { Trigger } from "~/components/kit/trigger";
import { ShowDeployments } from "./show-deployments";

interface Props {
	id: string;
	type:
		| "application"
		| "compose"
		| "schedule"
		| "server"
		| "backup"
		| "previewDeployment"
		| "volumeBackup";
	serverId?: string;
	refreshToken?: string;
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const ShowDeploymentsModal = ({
	id,
	type,
	serverId,
	refreshToken,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setIsOpen(true)}>{children}</Trigger>
			) : (
				open === undefined && (
					<Button onClick={() => setIsOpen(true)}>View logs</Button>
				)
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				size="max"
				header="Deployments"
			>
				{isOpen && (
					<ShowDeployments
						id={id}
						type={type}
						serverId={serverId}
						refreshToken={refreshToken}
						embedded
					/>
				)}
			</Modal>
		</>
	);
};
