import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";

interface Props {
	folderPath: string;
	onCreate: (filename: string, content: string) => void;
	onOpenChange?: (open: boolean) => void;
	alwaysVisible?: boolean;
}

export const CreateFileDialog = ({
	folderPath,
	onCreate,
	onOpenChange,
	alwaysVisible = false,
}: Props) => {
	const [visible, setVisible] = useState(false);
	const [filename, setFilename] = useState("");
	const [content, setContent] = useState("");

	const setOpen = (next: boolean) => {
		setVisible(next);
		onOpenChange?.(next);
		if (!next) {
			setFilename("");
			setContent("");
		}
	};

	const handleCreate = () => {
		if (!filename.trim()) return;
		onCreate(filename.trim(), content);
		setOpen(false);
	};

	return (
		<>
			<span
				className={alwaysVisible ? "" : "opacity-0 group-hover:opacity-100"}
			>
				<Button
					variant="inline-icon"
					iconName="add-plus"
					ariaLabel="Create file"
					onClick={() => setOpen(true)}
				/>
			</span>
			<Modal
				visible={visible}
				onDismiss={() => setOpen(false)}
				size="large"
				header="Create file"
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel="Create"
						onPrimary={handleCreate}
						disabled={!filename.trim()}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						handleCreate();
					}}
				>
					<SpaceBetween size="m">
						<FormField
							label="Filename"
							description={
								folderPath ? `New file in ${folderPath}/` : "New file in root"
							}
						>
							<Input
								value={filename}
								placeholder="e.g. .env.example"
								onChange={({ detail }) => setFilename(detail.value)}
							/>
						</FormField>
						<FormField label="Content" stretch>
							<CodeEditor
								value={content}
								onChange={(v) => setContent(v ?? "")}
								className="h-full"
								wrapperClassName="h-[200px]"
								lineWrapping
							/>
						</FormField>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
