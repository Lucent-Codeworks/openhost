import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { type ReactNode, useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { useRedisEditor } from "./redis-context";

type Props = {
	visible: boolean;
	onDismiss: () => void;
	header: string;
	description?: ReactNode;
	commands: string;
	confirmLabel?: string;
	/** Shown in the success notification. */
	successMessage?: string;
	/** Called with the reply of each command after a clean run. */
	onDone?: (outputs: string[]) => void;
	danger?: boolean;
	/** Reply text that means the command did nothing, e.g. `(integer) 0` from RENAMENX. */
	failureOutputs?: Record<string, string>;
	/** Form fields shown above the commands; changing them rewrites the commands. */
	children?: ReactNode;
	/** Blocks running, e.g. while a form field is invalid. */
	problem?: string | null;
	/** Runs first; a returned message stops the run and is shown as the error. */
	beforeRun?: () => Promise<string | null>;
};

/**
 * Shows the commands a change will send, lets the user tweak them, then runs
 * them. Every key-level and server-level change goes through here.
 */
export const RunCommandsModal = ({
	visible,
	onDismiss,
	header,
	description,
	commands,
	confirmLabel = "Run",
	successMessage,
	onDone,
	danger,
	failureOutputs,
	children,
	problem,
	beforeRun,
}: Props) => {
	const { run, refreshOverview, refreshKeys } = useRedisEditor();
	const [text, setText] = useState(commands);
	const [error, setError] = useState<string | null>(null);
	const [running, setRunning] = useState(false);

	useEffect(() => {
		if (visible) {
			setText(commands);
			setError(null);
		}
	}, [visible, commands]);

	const submit = async () => {
		setRunning(true);
		setError(null);
		try {
			const blocked = await beforeRun?.();
			if (blocked) {
				setError(blocked);
				return;
			}
			const result = await run(text);
			const failed = result.results.filter(
				(r) =>
					r.error ||
					Object.entries(failureOutputs ?? {}).some(
						([output]) => r.output === output,
					),
			);
			if (failed.length > 0 || result.stopped) {
				setError(
					[
						...failed.map((r) => {
							const known = Object.entries(failureOutputs ?? {}).find(
								([output]) => r.output === output,
							);
							return `${r.command}\n${known ? known[1] : r.output}`;
						}),
						result.stopped,
					]
						.filter(Boolean)
						.join("\n\n"),
				);
				refreshKeys();
				return;
			}
			await refreshOverview();
			refreshKeys();
			notify("success", { header: successMessage ?? "Changes applied" });
			onDone?.(result.results.map((r) => r.output));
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
					disabled={!text.trim() || !!problem}
				/>
			}
		>
			<SpaceBetween size="l">
				{description && <Box variant="p">{description}</Box>}
				{children}
				{problem && (
					<Box variant="small" color="text-status-error">
						{problem}
					</Box>
				)}
				{danger && <Alert type="warning">This can't be undone.</Alert>}
				<FormField
					label="Commands"
					description="One command per line, written as in redis-cli. You can edit them before running."
					stretch
				>
					<CodeEditor
						language="shell"
						value={text}
						onChange={setText}
						wrapperClassName="h-40"
						lineWrapping
					/>
				</FormField>
				{error && (
					<Alert type="error" header="Redis returned an error">
						<Box variant="code">
							<span style={{ whiteSpace: "pre-wrap" }}>{error}</span>
						</Box>
						<Box variant="small" color="text-body-secondary">
							Commands before the failing one have already run.
						</Box>
					</Alert>
				)}
			</SpaceBetween>
		</Modal>
	);
};
