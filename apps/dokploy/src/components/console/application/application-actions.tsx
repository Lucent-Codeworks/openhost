import Button from "@cloudscape-design/components/button";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { UpdateApplication } from "~/components/dashboard/application/update-application";
import { DockerTerminalModal } from "~/components/dashboard/settings/web-server/docker-terminal-modal";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";
import { notify } from "../notify";
import { ServiceActionsMenu } from "../service-page";

type Application = RouterOutputs["application"]["one"];
type Action = "deploy" | "rebuild" | "reload" | "start" | "stop" | "terminal";

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

export const ApplicationActions = ({
	application,
	disabled,
}: {
	application: Application;
	/** Set when the application's server can't take actions. */
	disabled?: boolean;
}) => {
	const navigate = useNavigate();
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const [dialog, setDialog] = useState<Action | null>(null);
	const canDeploy = !!permissions?.deployment.create && !disabled;

	const deploy = api.application.deploy.useMutation();
	const redeploy = api.application.redeploy.useMutation();
	const reload = api.application.reload.useMutation();
	const start = api.application.start.useMutation();
	const stop = api.application.stop.useMutation();

	const { applicationId, name, appName } = application;
	const isIdle = application.applicationStatus === "idle";
	const isDeploying = application.applicationStatus === "running";

	const run = async (
		action: () => Promise<unknown>,
		success: string,
		failure: string,
	) => {
		try {
			await action();
			notify("success", { header: success });
			await utils.application.one.invalidate({ applicationId });
			return true;
		} catch (error) {
			notify("error", { header: failure, content: errorMessage(error) });
			return false;
		}
	};

	const confirm = (
		action: Action,
		props: {
			title: string;
			description: string;
			confirmLabel: string;
			onClick: () => Promise<unknown>;
		},
	) => (
		<DialogAction
			open={dialog === action}
			onOpenChange={(open) => setDialog(open ? action : null)}
			{...props}
		/>
	);

	return (
		<SpaceBetween direction="horizontal" size="xs">
			<ServiceActionsMenu
				id={applicationId}
				type="application"
				serverId={application.serverId}
				edit={(props) => (
					<UpdateApplication applicationId={applicationId} {...props} />
				)}
				extraItems={[
					...(canDeploy
						? [
								{
									text: "Lifecycle",
									items: [
										{ id: "rebuild", text: "Rebuild" },
										{ id: "reload", text: "Reload" },
										isIdle
											? { id: "start", text: "Start" }
											: { id: "stop", text: "Stop" },
									],
								},
							]
						: []),
					{ id: "terminal", text: "Open terminal" },
				]}
				onExtraItem={(id) => setDialog(id as Action)}
			/>
			{canDeploy && (
				<Button
					variant="primary"
					loading={isDeploying}
					onClick={() => setDialog("deploy")}
				>
					{isDeploying ? "Deploying" : "Deploy"}
				</Button>
			)}
			{confirm("deploy", {
				title: `Deploy ${name}?`,
				description: "Downloads the source and runs a full build.",
				confirmLabel: "Deploy",
				onClick: async () => {
					const started = await run(
						() => deploy.mutateAsync({ applicationId }),
						`Deployment of ${name} started`,
						`Couldn't deploy ${name}`,
					);
					if (started) {
						navigate({
							to: ".",
							search: (prev) => ({ ...prev, tab: "deployments" }),
						});
					}
				},
			})}
			{confirm("rebuild", {
				title: `Rebuild ${name}?`,
				description:
					"Builds again from the code already downloaded, without fetching the source.",
				confirmLabel: "Rebuild",
				onClick: () =>
					run(
						() => redeploy.mutateAsync({ applicationId }),
						`Rebuild of ${name} started`,
						`Couldn't rebuild ${name}`,
					),
			})}
			{confirm("reload", {
				title: `Reload ${name}?`,
				description: "Restarts the running containers without building.",
				confirmLabel: "Reload",
				onClick: () =>
					run(
						() => reload.mutateAsync({ applicationId, appName }),
						`${name} reloaded`,
						`Couldn't reload ${name}`,
					),
			})}
			{confirm("start", {
				title: `Start ${name}?`,
				description: "Starts the application's containers.",
				confirmLabel: "Start",
				onClick: () =>
					run(
						() => start.mutateAsync({ applicationId }),
						`${name} started`,
						`Couldn't start ${name}`,
					),
			})}
			{confirm("stop", {
				title: `Stop ${name}?`,
				description:
					"Stops the application's containers. It stays offline until it's started or deployed again.",
				confirmLabel: "Stop",
				onClick: () =>
					run(
						() => stop.mutateAsync({ applicationId }),
						`${name} stopped`,
						`Couldn't stop ${name}`,
					),
			})}
			<DockerTerminalModal
				appName={appName}
				serverId={application.serverId ?? ""}
				serviceId={applicationId}
				open={dialog === "terminal"}
				onOpenChange={(open) => setDialog(open ? "terminal" : null)}
			/>
		</SpaceBetween>
	);
};
