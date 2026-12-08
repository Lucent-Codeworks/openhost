import Toggle from "@cloudscape-design/components/toggle";
import { useState } from "react";

export const ToggleAutoCheckUpdates = ({ disabled }: { disabled: boolean }) => {
	const [enabled, setEnabled] = useState<boolean>(
		localStorage.getItem("enableAutoCheckUpdates") === "true",
	);

	return (
		<Toggle
			checked={enabled}
			disabled={disabled}
			onChange={({ detail }) => {
				setEnabled(detail.checked);
				localStorage.setItem("enableAutoCheckUpdates", String(detail.checked));
			}}
		>
			Automatically check for new updates
		</Toggle>
	);
};
