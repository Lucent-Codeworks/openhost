import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import type React from "react";
import { lazy, Suspense, useEffect, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";
import LocalServerConfig from "./local-server-config";

const Terminal = lazy(() =>
	import("./terminal").then((e) => ({ default: e.Terminal })),
);

const getTerminalKey = () => {
	return `terminal-${Date.now()}`;
};

interface Props {
	children?: React.ReactNode;
	serverId: string;
	/** Ignored: `children` is always the trigger now. Kept for old callers. */
	asButton?: boolean;
	defaultOpen?: boolean;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const TerminalModal = ({
	children,
	serverId,
	defaultOpen = false,
	open,
	onOpenChange,
}: Props) => {
	const [terminalKey, setTerminalKey] = useState<string>(() =>
		getTerminalKey(),
	);
	const [ownOpen, setOwnOpen] = useState(defaultOpen);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};

	useEffect(() => {
		if (defaultOpen) setOwnOpen(true);
	}, [defaultOpen]);
	const isLocalServer = serverId === "local";

	const { data } = api.server.one.useQuery(
		{
			serverId,
		},
		{ enabled: !!serverId && !isLocalServer },
	);

	const handleLocalServerConfigSave = () => {
		// A new key remounts the terminal so it reconnects with the saved settings.
		setTerminalKey(getTerminalKey());
	};

	const trigger =
		children ?? (open === undefined ? <Button>Terminal</Button> : null);

	return (
		<>
			{trigger && <Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>}
			<Modal
				visible={visible}
				// Escape belongs to the shell running in the terminal.
				onDismiss={({ detail }) => {
					if (detail.reason !== "keyboard") setVisible(false);
				}}
				size="max"
				header={
					<Header description="A shell on the server, in your browser.">
						Terminal ({data?.name ?? serverId})
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						cancelLabel="Close"
					/>
				}
			>
				{visible && (
					<SpaceBetween size="m">
						{isLocalServer && (
							<LocalServerConfig onSave={handleLocalServerConfigSave} />
						)}
						<div className="h-[552px]">
							<Suspense fallback={<Spinner />}>
								<Terminal id="terminal" key={terminalKey} serverId={serverId} />
							</Suspense>
						</div>
					</SpaceBetween>
				)}
			</Modal>
		</>
	);
};
