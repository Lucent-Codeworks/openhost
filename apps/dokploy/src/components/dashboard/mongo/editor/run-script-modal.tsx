import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { type ReactNode, useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { useMongoEditor } from "./mongo-context";

type Props = {
	visible: boolean;
	onDismiss: () => void;
	header: string;
	description?: ReactNode;
	script: string;
	confirmLabel?: string;
	/** Shown in the success notification. */
	successMessage?: string;
	onDone?: () => void;
	danger?: boolean;
	children?: ReactNode;
};

/**
 * Shows the shell code a change will run, lets the user tweak it, then runs
 * it and refreshes the catalog. Every structural change goes through here.
 */
export const RunScriptModal = ({
	visible,
	onDismiss,
	header,
	description,
	script,
	confirmLabel = "Run",
	successMessage,
	onDone,
	danger,
	children,
}: Props) => {
	const { run, refreshCatalog } = useMongoEditor();
	const [text, setText] = useState(script);
	const [error, setError] = useState<string | null>(null);
	const [running, setRunning] = useState(false);

	useEffect(() => {
		if (visible) {
			setText(script);
			setError(null);
		}
	}, [visible, script]);

	const submit = async () => {
		setRunning(true);
		setError(null);
		try {
			const result = await run(text);
			if (result.error) {
				setError(result.error);
				return;
			}
			await refreshCatalog();
			notify("success", { header: successMessage ?? "Changes applied" });
			onDone?.();
			onDismiss();
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setRunning(false);
		}
	};

	return (
		<Modal
			visible={visible}
			onDismiss={onDismiss}
			header={header}
			size="large"
			footer={
				<ModalFooter
					onCancel={onDismiss}
					primaryLabel={confirmLabel}
					onPrimary={submit}
					loading={running}
					disabled={!text.trim()}
				/>
			}
		>
			<SpaceBetween size="l">
				{description && <Box variant="p">{description}</Box>}
				{children}
				{danger && <Alert type="warning">This can't be undone.</Alert>}
				<FormField
					label="Shell code"
					description="This is what will run in mongosh. You can edit it before running."
					stretch
				>
					<CodeEditor
						language="javascript"
						value={text}
						onChange={setText}
						wrapperClassName="h-56"
						lineWrapping
					/>
				</FormField>
				{error && (
					<Alert type="error" header="The database returned an error">
						<Box variant="code">
							<span style={{ whiteSpace: "pre-wrap" }}>{error}</span>
						</Box>
					</Alert>
				)}
			</SpaceBetween>
		</Modal>
	);
};
