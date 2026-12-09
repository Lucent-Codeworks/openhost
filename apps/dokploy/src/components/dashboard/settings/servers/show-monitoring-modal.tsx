import Modal from "@cloudscape-design/components/modal";
import { type ReactNode, useState } from "react";
import { Trigger } from "~/components/kit/trigger";
import { ShowPaidMonitoring } from "../../monitoring/paid/servers/show-paid-monitoring";

interface Props {
	url: string;
	token: string;
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const ShowMonitoringModal = ({
	url,
	token,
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

	return (
		<>
			{children && (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="max"
				header="Monitoring"
			>
				{visible && <ShowPaidMonitoring BASE_URL={url} token={token} />}
			</Modal>
		</>
	);
};
