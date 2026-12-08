import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, Rocket } from "lucide-react";
import { UpdateApplication } from "~/components/dashboard/application/update-application";
import { DeleteService } from "~/components/dashboard/compose/delete-service";
import { DockerTerminalModal } from "~/components/dashboard/settings/web-server/docker-terminal-modal";
import { TransferService } from "~/components/dashboard/shared/transfer-service";
import { DialogAction } from "~/components/shared/dialog-action";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { api, type RouterOutputs } from "~/utils/api";
import { notify } from "../notify";

type Application = RouterOutputs["application"]["one"];

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

// Keeps the menu open while its confirmation dialog is showing.
const keepMenuOpen = (event: Event) => event.preventDefault();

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
	const canDeploy = !!permissions?.deployment.create && !disabled;
	const canEdit = !!permissions?.service.create;
	const canDelete = !!permissions?.service.delete;

	const deploy = api.application.deploy.useMutation();
	const redeploy = api.application.redeploy.useMutation();
	const reload = api.application.reload.useMutation();
	const start = api.application.start.useMutation();
	const stop = api.application.stop.useMutation();

	const { applicationId, name } = application;
	const refresh = () => utils.application.one.invalidate({ applicationId });

	const run = async (
		action: () => Promise<unknown>,
		success: string,
		failure: string,
	) => {
		try {
			await action();
			notify("success", { header: success });
			await refresh();
			return true;
		} catch (error) {
			notify("error", { header: failure, content: errorMessage(error) });
			return false;
		}
	};

	const isIdle = application.applicationStatus === "idle";
	const isDeploying = application.applicationStatus === "running";

	return (
		<>
			{(canEdit || canDelete || canDeploy) && (
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button variant="outline" size="sm">
							Actions
							<ChevronDown className="opacity-70" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-60">
						{canDeploy && (
							<>
								<DialogAction
									title={`Rebuild ${name}?`}
									description="Builds again from the code already downloaded, without fetching the source."
									type="default"
									onClick={() =>
										run(
											() => redeploy.mutateAsync({ applicationId }),
											`Rebuild of ${name} started`,
											`Couldn't rebuild ${name}`,
										)
									}
								>
									<DropdownMenuItem onSelect={keepMenuOpen}>
										Rebuild
									</DropdownMenuItem>
								</DialogAction>
								<DialogAction
									title={`Reload ${name}?`}
									description="Restarts the running containers without building."
									type="default"
									onClick={() =>
										run(
											() =>
												reload.mutateAsync({
													applicationId,
													appName: application.appName,
												}),
											`${name} reloaded`,
											`Couldn't reload ${name}`,
										)
									}
								>
									<DropdownMenuItem onSelect={keepMenuOpen}>
										Reload
									</DropdownMenuItem>
								</DialogAction>
								{isIdle ? (
									<DialogAction
										title={`Start ${name}?`}
										description="Starts the application's containers."
										type="default"
										onClick={() =>
											run(
												() => start.mutateAsync({ applicationId }),
												`${name} started`,
												`Couldn't start ${name}`,
											)
										}
									>
										<DropdownMenuItem onSelect={keepMenuOpen}>
											Start
										</DropdownMenuItem>
									</DialogAction>
								) : (
									<DialogAction
										title={`Stop ${name}?`}
										description="Stops the application's containers. It stays offline until it's started or deployed again."
										onClick={() =>
											run(
												() => stop.mutateAsync({ applicationId }),
												`${name} stopped`,
												`Couldn't stop ${name}`,
											)
										}
									>
										<DropdownMenuItem onSelect={keepMenuOpen}>
											Stop
										</DropdownMenuItem>
									</DialogAction>
								)}
								<DropdownMenuSeparator />
							</>
						)}
						<DockerTerminalModal
							appName={application.appName}
							serverId={application.serverId ?? ""}
							serviceId={applicationId}
						>
							<DropdownMenuItem onSelect={keepMenuOpen}>
								Open terminal
							</DropdownMenuItem>
						</DockerTerminalModal>
						{canEdit && (
							<>
								<DropdownMenuSeparator />
								<UpdateApplication applicationId={applicationId}>
									<DropdownMenuItem onSelect={keepMenuOpen}>
										Edit name and description
									</DropdownMenuItem>
								</UpdateApplication>
								<TransferService
									id={applicationId}
									type="application"
									serverId={application.serverId}
								>
									<DropdownMenuItem onSelect={keepMenuOpen}>
										Move to another server
									</DropdownMenuItem>
								</TransferService>
							</>
						)}
						{canDelete && (
							<>
								<DropdownMenuSeparator />
								<DeleteService id={applicationId} type="application">
									<DropdownMenuItem
										onSelect={keepMenuOpen}
										className="text-destructive focus:text-destructive"
									>
										Delete
									</DropdownMenuItem>
								</DeleteService>
							</>
						)}
					</DropdownMenuContent>
				</DropdownMenu>
			)}
			{canDeploy && (
				<DialogAction
					title={`Deploy ${name}?`}
					description="Downloads the source and runs a full build."
					type="default"
					onClick={async () => {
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
					}}
				>
					<Button size="sm" isLoading={isDeploying}>
						{!isDeploying && <Rocket />}
						{isDeploying ? "Deploying" : "Deploy"}
					</Button>
				</DialogAction>
			)}
		</>
	);
};
