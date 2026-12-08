import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Toggle from "@cloudscape-design/components/toggle";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ShowBuildChooseForm } from "~/components/dashboard/application/build/show";
import { ShowProviderForm } from "~/components/dashboard/application/general/generic/show";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { DockerTerminalModal } from "../../settings/web-server/docker-terminal-modal";

interface Props {
	applicationId: string;
}

type Action = "deploy" | "reload" | "rebuild" | "start" | "stop";

export const ShowGeneralApplication = ({ applicationId }: Props) => {
	const navigate = useNavigate();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canDeploy = permissions?.deployment.create ?? false;
	const canUpdateService = permissions?.service.create ?? false;
	const { data, refetch } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const { mutateAsync: update } = api.application.update.useMutation();
	const start = api.application.start.useMutation();
	const stop = api.application.stop.useMutation();
	const deploy = api.application.deploy.useMutation();
	const reload = api.application.reload.useMutation();
	const redeploy = api.application.redeploy.useMutation();
	const [action, setAction] = useState<Action | null>(null);
	const [terminalOpen, setTerminalOpen] = useState(false);

	const isRunning = data?.applicationStatus === "running";

	const run = (
		promise: Promise<unknown>,
		success: string,
		failure: string,
		after?: () => void,
	) =>
		promise
			.then(() => {
				notify("success", { header: success });
				refetch();
				after?.();
			})
			.catch(() => notify("error", { header: failure }));

	const ACTIONS: Record<
		Action,
		{ title: string; description: string; onClick: () => Promise<unknown> }
	> = {
		deploy: {
			title: "Deploy application",
			description:
				"Pulls the latest source code and runs a full build, then replaces the running containers.",
			onClick: () =>
				run(
					deploy.mutateAsync({ applicationId }),
					"Deployment started",
					"Error deploying the application",
					() =>
						navigate({
							to: "/dashboard/project/$projectId/environment/$environmentId/services/application/$applicationId",
							params: {
								projectId: data?.environment.projectId ?? "",
								environmentId: data?.environmentId ?? "",
								applicationId,
							},
							search: { tab: "deployments" },
						}),
				),
		},
		reload: {
			title: "Reload application",
			description: "Restarts the application without rebuilding it.",
			onClick: () =>
				run(
					reload.mutateAsync({ applicationId, appName: data?.appName || "" }),
					"Application reloaded",
					"Error reloading the application",
				),
		},
		rebuild: {
			title: "Rebuild application",
			description:
				"Rebuilds from the code already on the server, without pulling new changes.",
			onClick: () =>
				run(
					redeploy.mutateAsync({ applicationId }),
					"Rebuild started",
					"Error rebuilding the application",
				),
		},
		start: {
			title: "Start application",
			description:
				"Starts the application. It needs a previous successful build.",
			onClick: () =>
				run(
					start.mutateAsync({ applicationId }),
					"Application started",
					"Error starting the application",
				),
		},
		stop: {
			title: "Stop application",
			description:
				"Stops the running containers. The application goes offline.",
			onClick: () =>
				run(
					stop.mutateAsync({ applicationId }),
					"Application stopped",
					"Error stopping the application",
				),
		},
	};

	const setFlag = async (
		field: "autoDeploy" | "cleanCache",
		enabled: boolean,
		label: string,
	) =>
		update({ applicationId, [field]: enabled })
			.then(async () => {
				notify("success", { header: `${label} ${enabled ? "on" : "off"}` });
				await refetch();
			})
			.catch(() => notify("error", { header: `Error updating ${label}` }));

	const current = action ? ACTIONS[action] : null;

	return (
		<SpaceBetween size="l">
			<Container
				header={
					<Header
						variant="h2"
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button iconName="script" onClick={() => setTerminalOpen(true)}>
									Terminal
								</Button>
								{canDeploy && (
									<>
										{data?.applicationStatus === "idle" ? (
											<Button
												loading={start.isPending}
												onClick={() => setAction("start")}
											>
												Start
											</Button>
										) : (
											<Button
												loading={stop.isPending}
												onClick={() => setAction("stop")}
											>
												Stop
											</Button>
										)}
										<Button
											loading={reload.isPending}
											onClick={() => setAction("reload")}
										>
											Reload
										</Button>
										<Button
											loading={redeploy.isPending}
											onClick={() => setAction("rebuild")}
										>
											Rebuild
										</Button>
										<Button
											variant="primary"
											loading={isRunning || deploy.isPending}
											onClick={() => setAction("deploy")}
										>
											Deploy
										</Button>
									</>
								)}
							</SpaceBetween>
						}
					>
						Deploy settings
					</Header>
				}
			>
				{canUpdateService ? (
					<ColumnLayout columns={2}>
						<FormField description="Deploy automatically when the source changes.">
							<Toggle
								checked={data?.autoDeploy || false}
								onChange={({ detail }) =>
									setFlag("autoDeploy", detail.checked, "Autodeploy")
								}
							>
								Autodeploy
							</Toggle>
						</FormField>
						<FormField description="Build without the Docker build cache.">
							<Toggle
								checked={data?.cleanCache || false}
								onChange={({ detail }) =>
									setFlag("cleanCache", detail.checked, "Clean cache")
								}
							>
								Clean cache
							</Toggle>
						</FormField>
					</ColumnLayout>
				) : null}
			</Container>
			<ShowProviderForm applicationId={applicationId} />
			<ShowBuildChooseForm applicationId={applicationId} />
			{current && (
				<DialogAction
					open={!!action}
					onOpenChange={(o) => !o && setAction(null)}
					title={current.title}
					confirmLabel={current.title.split(" ")[0]}
					description={current.description}
					onClick={current.onClick}
				/>
			)}
			<DockerTerminalModal
				appName={data?.appName || ""}
				serverId={data?.serverId || ""}
				serviceId={applicationId}
				open={terminalOpen}
				onOpenChange={setTerminalOpen}
			/>
		</SpaceBetween>
	);
};
