import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { UpdateServerIp } from "~/components/dashboard/settings/web-server/update-server-ip";
import { api } from "~/utils/api";
import { ShowModalLogs } from "../../web-server/show-modal-logs";
import { TerminalModal } from "../../web-server/terminal-modal";
import { TogglePanelPort } from "../../web-server/toggle-panel-port";
import { GPUSupportModal } from "../gpu-support-modal";

type Dialog = "terminal" | "logs" | "gpu" | "ip" | "port";

export const ShowDokployActions = () => {
	const [dialog, setDialog] = useState<Dialog | null>(null);
	const controlled = (kind: Dialog) => ({
		open: dialog === kind,
		onOpenChange: (open: boolean) => setDialog(open ? kind : null),
	});

	const { mutateAsync: reloadServer, isPending } =
		api.settings.reloadServer.useMutation();
	const { mutateAsync: cleanAllDeploymentQueue } =
		api.settings.cleanAllDeploymentQueue.useMutation();
	const { data: panelPort } = api.settings.getPanelPortStatus.useQuery();

	const reload = async () => {
		// Reloading restarts the server, so the request usually fails as the
		// connection drops; that still means the reload happened.
		await reloadServer().catch(() => undefined);
		notify("success", { header: "Reloaded the server" });
	};

	const cleanQueue = async () => {
		try {
			await cleanAllDeploymentQueue();
			notify("success", { header: "Cleaned the deployment queue" });
		} catch {
			notify("error", { header: "Couldn't clean the deployment queue" });
		}
	};

	return (
		<>
			<ButtonDropdown
				loading={isPending}
				disabled={isPending}
				items={[
					{ id: "reload", text: "Reload" },
					{ id: "terminal", text: "Terminal" },
					{ id: "logs", text: "View logs" },
					{ id: "gpu", text: "GPU setup" },
					{ id: "ip", text: "Update server IP" },
					{
						id: "port",
						text: `${panelPort?.enabled ? "Disable" : "Enable"} port 3000`,
					},
					{ id: "queue", text: "Clean all deployment queues" },
				]}
				onItemClick={({ detail }) => {
					if (detail.id === "reload") void reload();
					else if (detail.id === "queue") void cleanQueue();
					else setDialog(detail.id as Dialog);
				}}
			>
				Server
			</ButtonDropdown>
			<TerminalModal serverId="local" {...controlled("terminal")} />
			<ShowModalLogs appName="dokploy" {...controlled("logs")} />
			<GPUSupportModal {...controlled("gpu")} />
			<UpdateServerIp {...controlled("ip")} />
			<TogglePanelPort {...controlled("port")} />
		</>
	);
};
