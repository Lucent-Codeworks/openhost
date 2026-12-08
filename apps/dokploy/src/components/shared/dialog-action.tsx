import Box from "@cloudscape-design/components/box";
import Modal from "@cloudscape-design/components/modal";
import { type ReactNode, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";

interface Props {
	title?: ReactNode;
	description?: ReactNode;
	onClick: () => unknown;
	/** The element that opens the confirmation. */
	children?: ReactNode;
	disabled?: boolean;
	/** Ignored: Cloudscape confirmations use one primary button style. */
	type?: "default" | "destructive";
	confirmLabel?: string;
	/** Controlled mode, for opening from a ButtonDropdown item. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

/** A confirmation modal for a single action. */
export const DialogAction = ({
	onClick,
	children,
	description,
	title,
	disabled,
	confirmLabel,
	open: controlledOpen,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const open = controlledOpen ?? ownOpen;
	const setOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};

	const confirm = async () => {
		setBusy(true);
		try {
			await onClick();
			setOpen(false);
		} finally {
			setBusy(false);
		}
	};

	return (
		<>
			{children && <Trigger onOpen={() => setOpen(true)}>{children}</Trigger>}
			<Modal
				visible={open}
				onDismiss={() => !busy && setOpen(false)}
				header={title ?? "Are you sure?"}
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel={confirmLabel ?? "Confirm"}
						onPrimary={() => void confirm()}
						loading={busy}
						disabled={disabled}
					/>
				}
			>
				<Box variant="p">{description ?? "You can't undo this action."}</Box>
			</Modal>
		</>
	);
};
