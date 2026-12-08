import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { useEnvCompletionSource } from "~/components/shared/env-autocomplete";
import { VaultImportDialog } from "~/components/shared/vault-import-dialog";

const PLACEHOLDER = `NODE_ENV=production
DATABASE_URL=postgresql://localhost:5432/mydb
API_KEY=your-api-key-here`;

/** A modal that edits one block of shared variables, saved with Ctrl/Cmd+S. */
export const VariablesModal = ({
	open,
	onOpenChange,
	title,
	description,
	hint,
	value,
	canWrite,
	projectId,
	environmentId,
	onSave,
	saving,
	error,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description: string;
	hint: React.ReactNode;
	value: string;
	canWrite: boolean;
	projectId?: string;
	environmentId?: string;
	onSave: (env: string) => Promise<unknown>;
	saving: boolean;
	error?: string;
}) => {
	const [draft, setDraft] = useState(value);
	const completionSource = useEnvCompletionSource({
		includeShared: false,
		projectId,
		environmentId,
	});

	useEffect(() => {
		if (open) setDraft(value);
	}, [open, value]);

	const save = () => {
		if (!canWrite || saving) return;
		void onSave(draft);
	};

	useEffect(() => {
		if (!open) return;
		const onKeyDown = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.code === "KeyS") {
				e.preventDefault();
				save();
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	});

	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			size="large"
			header={
				<Header
					description={description}
					actions={
						canWrite && (
							<VaultImportDialog
								projectId={projectId}
								environmentId={environmentId}
								currentEnv={draft}
								onImport={setDraft}
							/>
						)
					}
				>
					{title}
				</Header>
			}
			footer={
				<ModalFooter
					onCancel={() => onOpenChange(false)}
					cancelLabel={canWrite ? "Cancel" : "Close"}
					primaryLabel={canWrite ? "Save" : undefined}
					onPrimary={save}
					loading={saving}
					disabled={draft === value}
				/>
			}
		>
			<SpaceBetween size="m">
				{error && (
					<Alert type="error" header="Couldn't save the variables">
						{error}
					</Alert>
				)}
				<Box variant="p" color="text-body-secondary">
					{hint}
				</Box>
				<CodeEditor
					completionSource={completionSource}
					lineWrapping
					language="properties"
					readOnly={!canWrite}
					wrapperClassName="h-[28rem] font-mono"
					placeholder={PLACEHOLDER}
					value={draft}
					onChange={setDraft}
				/>
			</SpaceBetween>
		</Modal>
	);
};
