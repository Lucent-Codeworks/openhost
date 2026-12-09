import Button from "@cloudscape-design/components/button";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Toggle from "@cloudscape-design/components/toggle";
import { useNavigate } from "@tanstack/react-router";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { DockerTerminalModal } from "../../settings/web-server/docker-terminal-modal";

interface Props {
	composeId: string;
	/** Hides the terminal button and autodeploy toggle, e.g. in a page header. */
	compact?: boolean;
}

export const ComposeActions = ({ composeId, compact }: Props) => {
	const navigate = useNavigate();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canDeploy = permissions?.deployment.create ?? false;
	const canUpdateService = permissions?.service.create ?? false;
	const { data, refetch } = api.compose.one.useQuery(
		{ composeId },
		{ enabled: !!composeId },
	);
	const { mutateAsync: update } = api.compose.update.useMutation();
	const { mutateAsync: deploy } = api.compose.deploy.useMutation();
	const { mutateAsync: redeploy } = api.compose.redeploy.useMutation();
	const { mutateAsync: start, isPending: isStarting } =
		api.compose.start.useMutation();
	const { mutateAsync: stop, isPending: isStopping } =
		api.compose.stop.useMutation();
	const isRunning = data?.composeStatus === "running";

	return (
		<SpaceBetween direction="horizontal" size="xs" alignItems="center">
			{canDeploy && (
				<DialogAction
					title="Deploy compose service?"
					confirmLabel="Deploy"
					description="Downloads the source code and runs a complete build."
					onClick={async () => {
						await deploy({ composeId })
							.then(() => {
								notify("success", { header: "Deployment started" });
								refetch();
								navigate({
									to: "/dashboard/project/$projectId/environment/$environmentId/services/compose/$composeId",
									params: {
										projectId: data?.environment.projectId ?? "",
										environmentId: data?.environmentId ?? "",
										composeId,
									},
									search: { tab: "deployments" },
								});
							})
							.catch(() => {
								notify("error", {
									header: "Couldn't deploy the compose service",
								});
							});
					}}
				>
					<Button variant="primary" loading={isRunning}>
						Deploy
					</Button>
				</DialogAction>
			)}
			{canDeploy && (
				<DialogAction
					title="Rebuild compose service?"
					confirmLabel="Rebuild"
					description="Rebuilds the compose service without downloading the source code."
					onClick={async () => {
						await redeploy({ composeId })
							.then(() => {
								notify("success", { header: "Rebuild started" });
								refetch();
							})
							.catch(() => {
								notify("error", {
									header: "Couldn't rebuild the compose service",
								});
							});
					}}
				>
					<Button iconName="refresh" loading={isRunning}>
						Rebuild
					</Button>
				</DialogAction>
			)}
			{canDeploy &&
				(data?.composeType === "docker-compose" &&
				data?.composeStatus === "idle" ? (
					<DialogAction
						title="Start compose service?"
						confirmLabel="Start"
						description="Starts the compose service. It needs a previous successful build."
						onClick={async () => {
							await start({ composeId })
								.then(() => {
									notify("success", { header: "Compose service started" });
									refetch();
								})
								.catch(() => {
									notify("error", {
										header: "Couldn't start the compose service",
									});
								});
						}}
					>
						<Button loading={isStarting}>Start</Button>
					</DialogAction>
				) : (
					<DialogAction
						title="Stop compose service?"
						confirmLabel="Stop"
						description="Stops the running compose service."
						onClick={async () => {
							await stop({ composeId })
								.then(() => {
									notify("success", { header: "Compose service stopped" });
									refetch();
								})
								.catch(() => {
									notify("error", {
										header: "Couldn't stop the compose service",
									});
								});
						}}
					>
						<Button loading={isStopping}>Stop</Button>
					</DialogAction>
				))}
			{!compact && (
				<DockerTerminalModal
					appName={data?.appName || ""}
					serverId={data?.serverId || ""}
					appType={data?.composeType || "docker-compose"}
					serviceId={data?.composeId}
				>
					<Button iconName="command-prompt">Open terminal</Button>
				</DockerTerminalModal>
			)}
			{!compact && canUpdateService && (
				<Toggle
					checked={data?.autoDeploy || false}
					onChange={async ({ detail }) => {
						await update({ composeId, autoDeploy: detail.checked })
							.then(async () => {
								notify("success", {
									header: detail.checked
										? "Autodeploy turned on"
										: "Autodeploy turned off",
								});
								await refetch();
							})
							.catch(() => {
								notify("error", { header: "Couldn't update autodeploy" });
							});
					}}
				>
					Autodeploy
				</Toggle>
			)}
		</SpaceBetween>
	);
};
