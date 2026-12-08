import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { type ReactNode, useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";

interface Props {
	patchId: string;
	entityId: string;
	type: "application" | "compose";
	onSuccess?: () => void;
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const EditPatchDialog = ({
	patchId,
	entityId,
	type,
	onSuccess,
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

	const { data: patch, isPending: isPatchLoading } = api.patch.one.useQuery(
		{ patchId },
		{ enabled: !!patchId && visible },
	);
	const [content, setContent] = useState("");

	useEffect(() => {
		if (patch) setContent(patch.content);
	}, [patch]);

	const utils = api.useUtils();
	const updatePatch = api.patch.update.useMutation();

	const handleSave = () => {
		updatePatch
			.mutateAsync({ patchId, content })
			.then(() => {
				notify("success", { header: "Patch saved" });
				utils.patch.byEntityId.invalidate({ id: entityId, type });
				onSuccess?.();
				setVisible(false);
			})
			.catch((err) => {
				notify("error", {
					header: "Error saving the patch",
					content: err.message,
				});
			});
	};

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			) : (
				open === undefined && (
					<Button
						variant="inline-icon"
						iconName="edit"
						ariaLabel="Edit patch"
						onClick={() => setVisible(true)}
					/>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="large"
				header={patch ? `Edit patch: ${patch.filePath}` : "Edit patch"}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Save"
						onPrimary={handleSave}
						loading={updatePatch.isPending}
						disabled={isPatchLoading}
					/>
				}
			>
				{isPatchLoading ? (
					<StatusIndicator type="loading">Loading patch</StatusIndicator>
				) : (
					<CodeEditor
						value={content}
						onChange={(value) => setContent(value ?? "")}
						className="h-[400px] w-full"
						wrapperClassName="h-[400px]"
						lineWrapping
					/>
				)}
			</Modal>
		</>
	);
};
