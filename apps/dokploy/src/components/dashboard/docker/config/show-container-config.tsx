import Modal from "@cloudscape-design/components/modal";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";

interface Props {
	containerId: string;
	serverId?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const ShowContainerConfig = ({
	containerId,
	serverId,
	open,
	onOpenChange,
}: Props) => {
	const { data, isPending } = api.docker.getConfig.useQuery(
		{ containerId, serverId },
		{ enabled: open && !!containerId },
	);
	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			size="large"
			header="Container config"
			footer={
				<ModalFooter onCancel={() => onOpenChange(false)} cancelLabel="Close" />
			}
		>
			{isPending ? (
				<StatusIndicator type="loading">Loading the config</StatusIndicator>
			) : (
				<CodeEditor
					language="json"
					lineWrapping
					lineNumbers={false}
					readOnly
					wrapperClassName="h-[60vh] font-mono"
					value={JSON.stringify(data, null, 2)}
				/>
			)}
		</Modal>
	);
};
