import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import { type ReactNode, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { GPUSupport } from "./gpu-support";

interface Props {
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const GPUSupportModal = ({ children, open, onOpenChange }: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const trigger =
		children ?? (open === undefined ? <Button>GPU setup</Button> : null);

	return (
		<>
			{trigger && <Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="large"
				header="Dokploy server GPU setup"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						cancelLabel="Close"
					/>
				}
			>
				{visible && <GPUSupport serverId="" />}
			</Modal>
		</>
	);
};
