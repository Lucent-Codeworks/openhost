import Box from "@cloudscape-design/components/box";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { ModalFooter } from "~/components/kit/modal-footer";
import type { LogLine } from "../dashboard/docker/logs/utils";
import { VirtualLogList } from "../dashboard/docker/logs/virtual-log-list";

interface Props {
	isOpen: boolean;
	onClose: () => void;
	filteredLogs: LogLine[];
	title?: string;
}

export const DrawerLogs = ({
	isOpen,
	onClose,
	filteredLogs,
	title = "Deployment logs",
}: Props) => (
	<Modal
		visible={isOpen}
		onDismiss={onClose}
		size="large"
		header={<Header>{title}</Header>}
		footer={<ModalFooter onCancel={onClose} cancelLabel="Close" />}
	>
		<VirtualLogList logs={filteredLogs} noTimestamp className="h-[60vh]">
			<Box textAlign="center" padding="xxl">
				<StatusIndicator type="loading">Waiting for logs</StatusIndicator>
			</Box>
		</VirtualLogList>
	</Modal>
);
