import { Loader2, MoreHorizontal } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { notify } from "~/components/console/notify";
import { ShowContainerConfig } from "~/components/dashboard/docker/config/show-container-config";
import { ShowContainerMounts } from "~/components/dashboard/docker/mounts/show-container-mounts";
import { ShowContainerNetworks } from "~/components/dashboard/docker/networks/show-container-networks";
import { DockerTerminalModal } from "~/components/dashboard/docker/terminal/docker-terminal-modal";
import { Button } from "~/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "~/components/ui/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { api } from "~/utils/api";

const DockerLogsId = lazy(() =>
	import("~/components/dashboard/docker/logs/docker-logs-id").then((e) => ({
		default: e.DockerLogsId,
	})),
);

type ContainerAction = "restart" | "start" | "stop" | "kill";

const PAST: Record<ContainerAction, string> = {
	restart: "restarted",
	start: "started",
	stop: "stopped",
	kill: "killed",
};

export const ContainerActionsMenu = ({
	container,
	serverId,
	serviceId,
	onActionComplete,
	triggerClassName,
}: {
	container: { containerId: string; name: string };
	serverId?: string;
	serviceId?: string;
	onActionComplete: () => void;
	triggerClassName?: string;
}) => {
	const [logsOpen, setLogsOpen] = useState(false);
	const [actionLoading, setActionLoading] = useState<string | null>(null);

	const mutations = {
		restart: api.docker.restartContainer.useMutation(),
		start: api.docker.startContainer.useMutation(),
		stop: api.docker.stopContainer.useMutation(),
		kill: api.docker.killContainer.useMutation(),
	};

	const handleAction = async (action: ContainerAction) => {
		setActionLoading(action);
		try {
			await mutations[action].mutateAsync({
				containerId: container.containerId,
				serverId,
			});
			notify("success", { header: `${container.name} ${PAST[action]}` });
			onActionComplete();
		} catch (error) {
			notify("error", {
				header: `Couldn't ${action} ${container.name}`,
				content: error instanceof Error ? error.message : "Unknown error",
			});
		} finally {
			setActionLoading(null);
		}
	};

	if (!container.containerId) return null;

	return (
		<Dialog open={logsOpen} onOpenChange={setLogsOpen}>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						variant="ghost"
						className={triggerClassName ?? "h-8 w-8 p-0"}
						aria-label={`Actions for ${container.name}`}
					>
						{actionLoading ? (
							<Loader2 className="h-4 w-4 animate-spin" />
						) : (
							<MoreHorizontal className="h-4 w-4" />
						)}
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuLabel>Actions</DropdownMenuLabel>
					<DialogTrigger asChild>
						<DropdownMenuItem
							className="cursor-pointer"
							onSelect={(e) => e.preventDefault()}
						>
							View Logs
						</DropdownMenuItem>
					</DialogTrigger>
					<ShowContainerConfig
						containerId={container.containerId}
						serverId={serverId || ""}
					/>
					<ShowContainerMounts
						containerId={container.containerId}
						serverId={serverId || ""}
					/>
					<ShowContainerNetworks
						containerId={container.containerId}
						serverId={serverId || ""}
					/>
					<DockerTerminalModal
						containerId={container.containerId}
						serverId={serverId || ""}
						serviceId={serviceId}
					>
						Terminal
					</DockerTerminalModal>
					<DropdownMenuSeparator />
					<DropdownMenuItem
						className="cursor-pointer"
						disabled={actionLoading !== null}
						onClick={() => handleAction("restart")}
					>
						Restart
					</DropdownMenuItem>
					<DropdownMenuItem
						className="cursor-pointer"
						disabled={actionLoading !== null}
						onClick={() => handleAction("start")}
					>
						Start
					</DropdownMenuItem>
					<DropdownMenuItem
						className="cursor-pointer"
						disabled={actionLoading !== null}
						onClick={() => handleAction("stop")}
					>
						Stop
					</DropdownMenuItem>
					<DropdownMenuItem
						className="cursor-pointer text-destructive focus:text-destructive"
						disabled={actionLoading !== null}
						onClick={() => handleAction("kill")}
					>
						Kill
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			<DialogContent className="sm:max-w-7xl">
				<DialogHeader>
					<DialogTitle>View Logs</DialogTitle>
					<DialogDescription>Logs for {container.name}</DialogDescription>
				</DialogHeader>
				<div className="flex flex-col gap-4 pt-2.5">
					<Suspense>
						<DockerLogsId
							containerId={container.containerId}
							serverId={serverId}
							runType="native"
							serviceId={serviceId}
						/>
					</Suspense>
				</div>
			</DialogContent>
		</Dialog>
	);
};
