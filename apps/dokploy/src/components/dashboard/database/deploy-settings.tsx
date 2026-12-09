import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { DrawerLogs } from "~/components/shared/drawer-logs";
import { api } from "~/utils/api";
import { type LogLine, parseLogs } from "../docker/logs/utils";
import { DockerTerminalModal } from "../settings/web-server/docker-terminal-modal";

const DONE = "Deployment completed successfully!";

/**
 * Deploy logs stream over a per-engine tRPC subscription, so each database
 * page calls its own `deployWithLogs.useSubscription` with these handlers.
 */
export const useDeployLogs = () => {
	const [active, setActive] = useState(false);
	const [open, setOpen] = useState(false);
	const [logs, setLogs] = useState<LogLine[]>([]);
	return {
		active,
		open,
		logs,
		start: () => {
			setLogs([]);
			setActive(true);
		},
		close: () => {
			setOpen(false);
			setActive(false);
			setLogs([]);
		},
		onData: (log: string) => {
			setOpen(true);
			if (log === DONE) setActive(false);
			setLogs((prev) => [...prev, ...parseLogs(log)]);
		},
		onError: () => setActive(false),
	};
};

interface Props {
	engine: string;
	data?: {
		appName: string;
		applicationStatus: string;
		serverId?: string | null;
	} | null;
	serviceId: string;
	deployLogs: ReturnType<typeof useDeployLogs>;
	refetch: () => unknown;
	reload: () => Promise<unknown>;
	start: () => Promise<unknown>;
	stop: () => Promise<unknown>;
	isReloading: boolean;
	isStarting: boolean;
	isStopping: boolean;
}

export const DatabaseDeploySettings = ({
	engine,
	data,
	serviceId,
	deployLogs,
	refetch,
	reload,
	start,
	stop,
	isReloading,
	isStarting,
	isStopping,
}: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canDeploy = permissions?.deployment.create ?? false;

	const run =
		(action: () => Promise<unknown>, done: string, failed: string) =>
		async () => {
			await action()
				.then(() => {
					notify("success", { header: done });
					refetch();
				})
				.catch(() => notify("error", { header: failed }));
		};

	return (
		<Container
			header={
				<Header
					variant="h2"
					description={`Deploy, reload, start or stop the ${engine} database.`}
				>
					Deploy settings
				</Header>
			}
		>
			<SpaceBetween direction="horizontal" size="xs">
				{canDeploy && (
					<DialogAction
						title={`Deploy ${engine}?`}
						confirmLabel="Deploy"
						description={`Downloads the image and sets up the ${engine} database.`}
						onClick={async () => {
							deployLogs.start();
							setTimeout(refetch, 1000);
						}}
					>
						<Button
							variant="primary"
							loading={data?.applicationStatus === "running"}
						>
							Deploy
						</Button>
					</DialogAction>
				)}
				{canDeploy && (
					<DialogAction
						title={`Reload ${engine}?`}
						confirmLabel="Reload"
						description={`Restarts the ${engine} service without rebuilding it.`}
						onClick={run(
							reload,
							`${engine} reloaded`,
							`Couldn't reload ${engine}`,
						)}
					>
						<Button iconName="refresh" loading={isReloading}>
							Reload
						</Button>
					</DialogAction>
				)}
				{canDeploy &&
					(data?.applicationStatus === "idle" ? (
						<DialogAction
							title={`Start ${engine}?`}
							confirmLabel="Start"
							description={`Starts the ${engine} database. It needs a previous successful deploy.`}
							onClick={run(
								start,
								`${engine} started`,
								`Couldn't start ${engine}`,
							)}
						>
							<Button loading={isStarting}>Start</Button>
						</DialogAction>
					) : (
						<DialogAction
							title={`Stop ${engine}?`}
							confirmLabel="Stop"
							description={`Stops the running ${engine} database.`}
							onClick={run(
								stop,
								`${engine} stopped`,
								`Couldn't stop ${engine}`,
							)}
						>
							<Button loading={isStopping}>Stop</Button>
						</DialogAction>
					))}
				<DockerTerminalModal
					appName={data?.appName || ""}
					serviceId={serviceId}
					serverId={data?.serverId || ""}
				>
					<Button iconName="command-prompt">Open terminal</Button>
				</DockerTerminalModal>
			</SpaceBetween>
			<DrawerLogs
				isOpen={deployLogs.open}
				onClose={() => {
					deployLogs.close();
					refetch();
				}}
				filteredLogs={deployLogs.logs}
			/>
		</Container>
	);
};
