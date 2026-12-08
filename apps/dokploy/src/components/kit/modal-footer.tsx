import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import SpaceBetween from "@cloudscape-design/components/space-between";
import type { ReactNode } from "react";

/** The standard modal footer: Cancel as a link, then the primary action. */
export const ModalFooter = ({
	onCancel,
	cancelLabel = "Cancel",
	primaryLabel,
	onPrimary,
	loading,
	disabled,
	extra,
}: {
	onCancel: () => void;
	cancelLabel?: string;
	primaryLabel?: string;
	onPrimary?: () => void;
	loading?: boolean;
	disabled?: boolean;
	/** Extra buttons placed before Cancel. */
	extra?: ReactNode;
}) => (
	<Box float="right">
		<SpaceBetween direction="horizontal" size="xs">
			{extra}
			<Button variant="link" onClick={onCancel}>
				{cancelLabel}
			</Button>
			{primaryLabel && (
				<Button
					variant="primary"
					loading={loading}
					disabled={disabled}
					onClick={onPrimary}
				>
					{primaryLabel}
				</Button>
			)}
		</SpaceBetween>
	</Box>
);
