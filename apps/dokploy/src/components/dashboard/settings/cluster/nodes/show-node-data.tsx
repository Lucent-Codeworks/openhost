import Modal from "@cloudscape-design/components/modal";
import { CodeEditor } from "~/components/shared/code-editor";

interface Props {
	data: unknown;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const ShowNodeData = ({ data, open, onOpenChange }: Props) => (
	<Modal
		visible={open}
		onDismiss={() => onOpenChange(false)}
		size="large"
		header="Node configuration"
	>
		<CodeEditor
			language="json"
			lineWrapping
			lineNumbers={false}
			readOnly
			value={JSON.stringify(data, null, 2)}
		/>
	</Modal>
);
