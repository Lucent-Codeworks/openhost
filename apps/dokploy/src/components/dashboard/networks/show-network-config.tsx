import Alert from "@cloudscape-design/components/alert";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";

interface Props {
	networkId: string;
	networkName: string;
	open: boolean;
	onClose: () => void;
}

export const ShowNetworkConfig = ({
	networkId,
	networkName,
	open,
	onClose,
}: Props) => {
	const { data, isLoading, error } = api.network.inspect.useQuery(
		{ networkId },
		{ enabled: open },
	);

	return (
		<Modal
			visible={open}
			onDismiss={onClose}
			size="large"
			header={
				<Header description={`docker network inspect ${networkName}`}>
					Network config
				</Header>
			}
			footer={<ModalFooter onCancel={onClose} cancelLabel="Close" />}
		>
			{error ? (
				<Alert type="error">{error.message}</Alert>
			) : isLoading ? (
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
