import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import { useState } from "react";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

const ipSchema = z.union([z.ipv4(), z.ipv6()]);

export interface Session {
	terminal: string;
	user: string;
	from: string | null;
	isPanelSession: boolean;
}

interface Props {
	serverId: string;
	session: Session | null;
	canEdit: boolean;
	onDisconnected: () => Promise<unknown>;
}

/** The Actions menu for the selected SSH session. */
export const SessionActions = ({
	serverId,
	session,
	canEdit,
	onDisconnected,
}: Props) => {
	const [dialog, setDialog] = useState<"disconnect" | "ban" | null>(null);
	const disconnect = api.serverSecurity.disconnectSession.useMutation();
	const from = session?.from ?? null;
	const canBan =
		!!from && ipSchema.safeParse(from).success && !session?.isPanelSession;

	const run = async (banIp?: string) => {
		if (!session) return;
		try {
			await disconnect.mutateAsync({
				serverId,
				terminal: session.terminal,
				banIp,
			});
			notify("success", {
				header: banIp
					? `Disconnected the session and banned ${banIp}`
					: "Disconnected the session",
			});
			await onDisconnected();
		} catch (err) {
			notify("error", {
				header: "Couldn't disconnect the session",
				content: (err as Error).message,
			});
		}
	};

	const target = session
		? `${session.user} on ${session.terminal}${from ? ` (${from})` : ""}`
		: "";

	return (
		<>
			<ButtonDropdown
				disabled={!session || !canEdit}
				loading={disconnect.isPending}
				items={[
					{ id: "disconnect", text: "Disconnect" },
					{ id: "ban", text: "Disconnect and ban IP", disabled: !canBan },
				]}
				onItemClick={({ detail }) =>
					setDialog(detail.id as "disconnect" | "ban")
				}
			>
				Actions
			</ButtonDropdown>
			<DialogAction
				open={dialog === "disconnect"}
				onOpenChange={(open) => !open && setDialog(null)}
				title="Disconnect session"
				confirmLabel="Disconnect"
				description={
					session?.isPanelSession
						? `This session comes from the openhost panel, probably a teammate using the openhost terminal. Disconnect ${target}?`
						: `${target} will be disconnected immediately. They can log in again unless you also ban their IP.`
				}
				onClick={() => run()}
			/>
			<DialogAction
				open={dialog === "ban"}
				onOpenChange={(open) => !open && setDialog(null)}
				title="Disconnect and ban IP"
				confirmLabel="Disconnect and ban"
				description={`${target} will be disconnected and ${from} banned on every port until you unban it from the Fail2ban tab.`}
				onClick={() => run(from ?? undefined)}
			/>
		</>
	);
};
