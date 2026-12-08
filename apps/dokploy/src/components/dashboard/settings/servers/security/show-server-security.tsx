import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import Tabs from "@cloudscape-design/components/tabs";
import { type ReactNode, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";
import { ActivityTab } from "./activity-tab";
import { ExposedPortsTab } from "./exposed-ports-tab";
import { Fail2banTab } from "./fail2ban-tab";
import { SshTab } from "./ssh-tab";
import { UpdatesTab } from "./updates-tab";

interface Props {
	serverId: string;
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const ShowServerSecurity = ({
	serverId,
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
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canEdit = !!permissions?.server.create;
	const trigger =
		children ?? (open === undefined ? <Button>Security</Button> : null);

	return (
		<>
			{trigger && <Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="max"
				header={
					<Header description="Harden this server and review what is exposed and who is connecting to it. Changes are applied directly on the server over SSH.">
						Server security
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
					<Tabs
						tabs={[
							{
								id: "fail2ban",
								label: "Fail2ban",
								content: <Fail2banTab serverId={serverId} canEdit={canEdit} />,
							},
							{
								id: "ports",
								label: "Exposed ports",
								content: <ExposedPortsTab serverId={serverId} />,
							},
							{
								id: "ssh",
								label: "SSH",
								content: <SshTab serverId={serverId} canEdit={canEdit} />,
							},
							{
								id: "updates",
								label: "Updates",
								content: <UpdatesTab serverId={serverId} />,
							},
							{
								id: "activity",
								label: "Activity",
								content: <ActivityTab serverId={serverId} canEdit={canEdit} />,
							},
						]}
					/>
				)}
			</Modal>
		</>
	);
};
