import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { useHealthCheckAfterMutation } from "~/hooks/use-health-check-after-mutation";
import { api } from "~/utils/api";

const INLINE_LIMIT = 3;

const describeHosts = (hosts: string[]) =>
	hosts.length <= INLINE_LIMIT ? hosts.join(", ") : `${hosts.length} hosts`;

export const showCertificateConflictsHint = (hosts?: string[]) => {
	if (!hosts?.length) return;
	notify("warning", {
		header: `An old Let's Encrypt certificate is still served for ${describeHosts(hosts)}`,
		content:
			"Use Fix certificate conflicts in this server's Traefik actions to remove it.",
	});
};

const HostList = ({ hosts }: { hosts: string[] }) => (
	<div>
		{hosts.map((host) => (
			<Box key={host} variant="code" display="block">
				{host}
			</Box>
		))}
	</div>
);

export const FixCertificateConflicts = ({
	serverId,
	children,
	open,
	onOpenChange,
}: {
	serverId?: string;
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}) => {
	const utils = api.useUtils();
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const { data: hosts } = api.settings.certificateConflicts.useQuery({
		serverId,
	});
	const { mutateAsync, isPending } =
		api.settings.fixCertificateConflicts.useMutation();
	const { execute, isExecuting } = useHealthCheckAfterMutation({
		initialDelay: 5000,
		pollInterval: 4000,
		successMessage: "Certificate conflicts fixed",
		onSuccess: () => utils.settings.certificateConflicts.invalidate(),
	});

	if (!hosts?.length) return null;

	const fix = async () => {
		try {
			const removed = await mutateAsync({ serverId, hosts });
			setVisible(false);
			if (removed.length === 0) {
				notify("info", { header: "No certificate conflicts found" });
				await utils.settings.certificateConflicts.invalidate();
				return;
			}
			await execute(async () => removed);
		} catch (error) {
			notify("error", {
				header:
					(error as Error)?.message || "Couldn't fix certificate conflicts",
			});
		}
	};

	const trigger =
		children ??
		(open === undefined ? <Button>Fix certificate conflicts</Button> : null);

	return (
		<>
			{trigger && <Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>}
			<Modal
				visible={visible}
				onDismiss={() => !isPending && setVisible(false)}
				header="Fix certificate conflicts"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Fix conflicts"
						onPrimary={() => void fix()}
						loading={isPending}
						disabled={isExecuting}
					/>
				}
			>
				<SpaceBetween size="m">
					<Alert type="warning">
						Traefik will restart. Sites on this server will be down until it is
						back up.
					</Alert>
					<Box variant="p">
						An old Let's Encrypt certificate is served instead of the one you
						chose.{" "}
						{hosts.length > INLINE_LIMIT
							? `It will be removed for ${hosts.length} hosts.`
							: "It will be removed for:"}
					</Box>
					{hosts.length > INLINE_LIMIT ? (
						<ExpandableSection headerText={`Hosts to fix (${hosts.length})`}>
							<HostList hosts={hosts} />
						</ExpandableSection>
					) : (
						<HostList hosts={hosts} />
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};
