import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";

interface Props {
	nodeId: string;
	serverId?: string;
}

export const ShowNodeConfig = ({ nodeId, serverId }: Props) => {
	const [visible, setVisible] = useState(false);
	const { data, isLoading } = api.swarm.getNodeInfo.useQuery(
		{ nodeId, serverId },
		{ enabled: visible },
	);
	return (
		<>
			<Button onClick={() => setVisible(true)}>Config</Button>
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="large"
				header={
					<Header description="The node's full metadata.">Node config</Header>
				}
				footer={
					<ModalFooter onCancel={() => setVisible(false)} cancelLabel="Close" />
				}
			>
				{isLoading ? (
					<StatusIndicator type="loading">Loading the config</StatusIndicator>
				) : (
					<CodeEditor
						language="json"
						lineNumbers={false}
						readOnly
						wrapperClassName="h-[60vh] font-mono"
						value={JSON.stringify(data, null, 2)}
					/>
				)}
			</Modal>
		</>
	);
};
