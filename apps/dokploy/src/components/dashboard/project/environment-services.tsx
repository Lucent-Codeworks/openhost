import { Link } from "@tanstack/react-router";
import {
	Ban,
	CheckCircle2,
	ChevronDown,
	Folder,
	FolderInput,
	Play,
	PlusIcon,
	Trash2,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { toast } from "sonner";
import { notify } from "~/components/console/notify";
import { AddAiAssistant } from "~/components/dashboard/project/add-ai-assistant";
import { AddApplication } from "~/components/dashboard/project/add-application";
import { AddCompose } from "~/components/dashboard/project/add-compose";
import { AddDatabase } from "~/components/dashboard/project/add-database";
import { AddImport } from "~/components/dashboard/project/add-import";
import { AddTemplate } from "~/components/dashboard/project/add-template";
import { DuplicateProject } from "~/components/dashboard/project/duplicate-project";
import { AlertBlock } from "~/components/shared/alert-block";
import { DialogAction } from "~/components/shared/dialog-action";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { api, type RouterOutputs } from "~/utils/api";
import { useServiceActions } from "~/utils/hooks/use-service-actions";

export type EnvironmentService = {
	serverId?: string | null;
	serverName?: string | null;
	name: string;
	type:
		| "mariadb"
		| "application"
		| "postgres"
		| "mysql"
		| "mongo"
		| "redis"
		| "compose"
		| "libsql";
	description?: string | null;
	id: string;
	createdAt: string;
	status?: "idle" | "running" | "done" | "error";
	lastDeployDate?: Date | null;
	icon?: string | null;
	compose?: { appName: string; composeType: "docker-compose" | "stack" };
};

type Environment = RouterOutputs["environment"]["one"];

export const extractServicesFromEnvironment = (
	environment: Environment | undefined,
) => {
	if (!environment) return [];

	const allServices: EnvironmentService[] = [];

	const applications: EnvironmentService[] =
		environment.applications?.map((item) => {
			// Get the most recent deployment date
			let lastDeployDate: Date | null = null;
			const deployments = (item as any).deployments;
			if (deployments && deployments.length > 0) {
				for (const deployment of deployments) {
					const deployDate = new Date(
						deployment.finishedAt ||
							deployment.startedAt ||
							deployment.createdAt,
					);
					if (!lastDeployDate || deployDate > lastDeployDate) {
						lastDeployDate = deployDate;
					}
				}
			}
			return {
				name: item.name,
				type: "application",
				id: item.applicationId,
				createdAt: item.createdAt,
				status: item.applicationStatus,
				description: item.description,
				serverId: item.serverId,
				serverName: item?.server?.name || null,
				lastDeployDate,
				icon: item.icon || null,
			};
		}) || [];

	const mariadb: EnvironmentService[] =
		environment.mariadb?.map((item) => ({
			name: item.name,
			type: "mariadb",
			id: item.mariadbId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	const postgres: EnvironmentService[] =
		environment.postgres?.map((item) => ({
			name: item.name,
			type: "postgres",
			id: item.postgresId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	const mongo: EnvironmentService[] =
		environment.mongo?.map((item) => ({
			name: item.name,
			type: "mongo",
			id: item.mongoId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	const redis: EnvironmentService[] =
		environment.redis?.map((item) => ({
			name: item.name,
			type: "redis",
			id: item.redisId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	const mysql: EnvironmentService[] =
		environment.mysql?.map((item) => ({
			name: item.name,
			type: "mysql",
			id: item.mysqlId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	const compose: EnvironmentService[] =
		environment.compose?.map((item) => {
			// Get the most recent deployment date
			let lastDeployDate: Date | null = null;
			const deployments = (item as any).deployments;
			if (deployments && deployments.length > 0) {
				for (const deployment of deployments) {
					const deployDate = new Date(
						deployment.finishedAt ||
							deployment.startedAt ||
							deployment.createdAt,
					);
					if (!lastDeployDate || deployDate > lastDeployDate) {
						lastDeployDate = deployDate;
					}
				}
			}
			return {
				name: item.name,
				type: "compose",
				id: item.composeId,
				createdAt: item.createdAt,
				status: item.composeStatus,
				description: item.description,
				serverId: item.serverId,
				serverName: item?.server?.name || null,
				lastDeployDate,
				icon: item.icon || null,
				compose: { appName: item.appName, composeType: item.composeType },
			};
		}) || [];

	const libsql: EnvironmentService[] =
		environment.libsql?.map((item) => ({
			name: item.name,
			type: "libsql",
			id: item.libsqlId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	allServices.push(
		...applications,
		...compose,
		...libsql,
		...mysql,
		...redis,
		...mongo,
		...postgres,
		...mariadb,
	);

	allServices.sort((a, b) => {
		return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
	});

	return allServices;
};

type BulkAction = "start" | "stop" | "deploy" | "move" | "delete";

const BULK_WORDS: Record<BulkAction, { progress: string; done: string }> = {
	start: { progress: "Starting", done: "started" },
	stop: { progress: "Stopping", done: "stopped" },
	deploy: { progress: "Queueing", done: "queued for deployment" },
	move: { progress: "Moving", done: "moved" },
	delete: { progress: "Deleting", done: "deleted" },
};

const pluralServices = (count: number) =>
	`${count} service${count === 1 ? "" : "s"}`;

type Failure = { id: string; name: string; reason: string };

const MAX_LISTED_FAILURES = 5;

const FailureList = ({ failures }: { failures: Failure[] }) => (
	<ul className="list-disc pl-4">
		{failures.slice(0, MAX_LISTED_FAILURES).map((failure) => (
			<li key={failure.id}>
				<span className="font-medium text-foreground">{failure.name}</span>:{" "}
				{failure.reason}
			</li>
		))}
		{failures.length > MAX_LISTED_FAILURES && (
			<li>and {failures.length - MAX_LISTED_FAILURES} more</li>
		)}
	</ul>
);

type BulkServiceActionsProps = {
	environmentId: string;
	/** The services the selection is resolved against. */
	services: EnvironmentService[];
	/** Every service in the environment, offered when duplicating. */
	allServices: EnvironmentService[];
	selectedIds: string[];
	onClearSelection: () => void;
	onRefetch: () => void;
	label?: ReactNode;
	size?: "default" | "sm";
};

export const BulkServiceActions = ({
	environmentId,
	services,
	allServices,
	selectedIds,
	onClearSelection,
	onRefetch,
	label = "Bulk Actions",
	size = "default",
}: BulkServiceActionsProps) => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: allProjects } = api.project.all.useQuery();
	const { runServiceAction } = useServiceActions();
	const [isBulkActionLoading, setIsBulkActionLoading] = useState(false);
	const [isDropdownOpen, setIsDropdownOpen] = useState(false);
	const [isMoveDialogOpen, setIsMoveDialogOpen] = useState(false);
	const [isBulkDeleteDialogOpen, setIsBulkDeleteDialogOpen] = useState(false);
	const [deleteVolumes, setDeleteVolumes] = useState(false);
	const [selectedTargetProject, setSelectedTargetProject] =
		useState<string>("");
	const [selectedTargetEnvironment, setSelectedTargetEnvironment] =
		useState<string>("");

	const { data: selectedProjectEnvironments } =
		api.environment.byProjectId.useQuery(
			{ projectId: selectedTargetProject },
			{ enabled: !!selectedTargetProject },
		);

	const selectedServicesWithRunningStatus = useMemo(
		() =>
			services.filter(
				(service) =>
					selectedIds.includes(service.id) && service.status === "running",
			),
		[services, selectedIds],
	);

	const runBulkAction = async (
		action: BulkAction,
		options: { deleteVolumes?: boolean; targetEnvironmentId?: string } = {},
	) => {
		const targets = services.filter((s) => selectedIds.includes(s.id));
		if (targets.length === 0) return;
		const words = BULK_WORDS[action];
		const id = notify("in-progress", {
			header: `${words.progress} ${pluralServices(targets.length)}`,
		});
		setIsBulkActionLoading(true);
		setIsDropdownOpen(false);

		const failures: Failure[] = [];
		for (const service of targets) {
			try {
				await runServiceAction(action, service, options);
			} catch (error) {
				failures.push({
					id: service.id,
					name: service.name,
					reason: error instanceof Error ? error.message : "Unknown error",
				});
			}
		}
		const succeeded = targets.length - failures.length;

		if (action === "move" || action === "delete") {
			await utils.environment.one.invalidate({ environmentId });
		}
		if (succeeded > 0) onRefetch();

		const content = failures.length > 0 && <FailureList failures={failures} />;
		if (failures.length === 0) {
			notify("success", {
				id,
				header: `${pluralServices(succeeded)} ${words.done}`,
			});
		} else if (succeeded === 0) {
			notify("error", {
				id,
				header: `Couldn't ${action} ${pluralServices(failures.length)}`,
				content,
			});
		} else {
			notify("warning", {
				id,
				header: `${succeeded} of ${pluralServices(targets.length)} ${words.done}`,
				content,
			});
		}

		onClearSelection();
		setIsBulkActionLoading(false);
	};

	const handleBulkStart = () => runBulkAction("start");
	const handleBulkStop = () => runBulkAction("stop");
	const handleBulkDeploy = () => runBulkAction("deploy");
	const handleBulkDelete = (deleteVolumes = false) =>
		runBulkAction("delete", { deleteVolumes });

	const handleBulkMove = async () => {
		if (!selectedTargetProject) {
			toast.error("Please select a target project");
			return;
		}
		if (!selectedTargetEnvironment) {
			toast.error("Please select a target environment");
			return;
		}
		setIsMoveDialogOpen(false);
		await runBulkAction("move", {
			targetEnvironmentId: selectedTargetEnvironment,
		});
		setSelectedTargetProject("");
		setSelectedTargetEnvironment("");
	};

	return (
		<DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
			<DropdownMenuTrigger asChild>
				<Button
					variant="outline"
					size={size}
					disabled={selectedIds.length === 0}
					isLoading={isBulkActionLoading}
				>
					{label}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuLabel>Actions</DropdownMenuLabel>
				<DropdownMenuSeparator />
				<DialogAction
					title="Start Services"
					description={`Are you sure you want to start ${selectedIds.length} services?`}
					type="default"
					onClick={handleBulkStart}
				>
					<Button variant="ghost" className="w-full justify-start">
						<CheckCircle2 className="mr-2 h-4 w-4" />
						Start
					</Button>
				</DialogAction>
				<DialogAction
					title="Deploy Services"
					description={`Are you sure you want to deploy ${selectedIds.length} service${selectedIds.length !== 1 ? "s" : ""}? This will redeploy/restart the selected services.`}
					onClick={handleBulkDeploy}
					type="default"
					disabled={selectedIds.length === 0 || isBulkActionLoading}
				>
					<Button variant="ghost" className="w-full justify-start">
						<Play className="mr-2 h-4 w-4" />
						Deploy
					</Button>
				</DialogAction>
				<DialogAction
					title="Stop Services"
					description={`Are you sure you want to stop ${selectedIds.length} services?`}
					type="destructive"
					onClick={handleBulkStop}
				>
					<Button
						variant="ghost"
						className="w-full justify-start text-destructive"
					>
						<Ban className="mr-2 h-4 w-4" />
						Stop
					</Button>
				</DialogAction>
				{permissions?.service.delete && (
					<>
						<DialogAction
							title="Delete Services"
							description={
								<div className="space-y-3">
									<p>
										Are you sure you want to delete {selectedIds.length}{" "}
										services? This action cannot be undone.
									</p>
									{selectedServicesWithRunningStatus.length > 0 && (
										<AlertBlock type="warning">
											Warning: {selectedServicesWithRunningStatus.length} of the
											selected services are currently running. Please stop these
											services first before deleting:{" "}
											{selectedServicesWithRunningStatus
												.map((s) => s.name)
												.join(", ")}
										</AlertBlock>
									)}
								</div>
							}
							type="destructive"
							disabled={selectedServicesWithRunningStatus.length > 0}
							onClick={() => setIsBulkDeleteDialogOpen(true)}
						>
							<Button
								variant="ghost"
								className="w-full justify-start text-destructive"
							>
								<Trash2 className="mr-2 h-4 w-4" />
								Delete
							</Button>
						</DialogAction>
						<DuplicateProject
							environmentId={environmentId}
							services={allServices}
							selectedServiceIds={selectedIds}
						/>
					</>
				)}

				<Dialog open={isMoveDialogOpen} onOpenChange={setIsMoveDialogOpen}>
					<DialogTrigger asChild>
						<Button variant="ghost" className="w-full justify-start">
							<FolderInput className="mr-2 h-4 w-4" />
							Move
						</Button>
					</DialogTrigger>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>Move Services</DialogTitle>
							<DialogDescription>
								Select the target project and environment to move{" "}
								{selectedIds.length} services
							</DialogDescription>
						</DialogHeader>
						<div className="flex flex-col gap-4">
							{allProjects?.length === 0 ? (
								<div className="flex flex-col items-center justify-center gap-2 py-4">
									<FolderInput className="h-8 w-8 text-muted-foreground" />
									<p className="text-sm text-muted-foreground text-center">
										No other projects available. Create a new project first to
										move services.
									</p>
								</div>
							) : (
								<>
									{/* Step 1: Select Project */}
									<div className="flex flex-col gap-2">
										<label
											htmlFor="target-project"
											className="text-sm font-medium"
										>
											Target Project
										</label>
										<Select
											value={selectedTargetProject}
											onValueChange={(value) => {
												setSelectedTargetProject(value);
												setSelectedTargetEnvironment(""); // Reset environment when project changes
											}}
										>
											<SelectTrigger>
												<SelectValue placeholder="Select target project" />
											</SelectTrigger>
											<SelectContent>
												{allProjects?.map((project) => (
													<SelectItem
														key={project.projectId}
														value={project.projectId}
													>
														{project.name}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</div>

									{/* Step 2: Select Environment (only show if project is selected) */}
									{selectedTargetProject && (
										<div className="flex flex-col gap-2">
											<label
												htmlFor="target-environment"
												className="text-sm font-medium"
											>
												Target Environment
											</label>
											<Select
												value={selectedTargetEnvironment}
												onValueChange={setSelectedTargetEnvironment}
											>
												<SelectTrigger>
													<SelectValue placeholder="Select target environment" />
												</SelectTrigger>
												<SelectContent>
													{selectedProjectEnvironments
														?.filter(
															(env) => env.environmentId !== environmentId,
														)
														.map((env) => (
															<SelectItem
																key={env.environmentId}
																value={env.environmentId}
															>
																{env.name}
															</SelectItem>
														))}
												</SelectContent>
											</Select>
										</div>
									)}
								</>
							)}
						</div>
						<DialogFooter>
							<Button
								variant="outline"
								onClick={() => {
									setIsMoveDialogOpen(false);
									setSelectedTargetProject("");
									setSelectedTargetEnvironment("");
								}}
							>
								Cancel
							</Button>
							<Button
								onClick={handleBulkMove}
								isLoading={isBulkActionLoading}
								disabled={
									allProjects?.length === 0 ||
									!selectedTargetProject ||
									!selectedTargetEnvironment
								}
							>
								Move Services
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>

				{/* Bulk Delete Dialog */}
				<Dialog
					open={isBulkDeleteDialogOpen}
					onOpenChange={(open) => {
						setIsBulkDeleteDialogOpen(open);
						if (!open) setDeleteVolumes(false);
					}}
				>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>Delete Services</DialogTitle>
							<DialogDescription>
								Are you sure you want to delete {selectedIds.length} service
								{selectedIds.length !== 1 ? "s" : ""}? This action cannot be
								undone.
							</DialogDescription>
						</DialogHeader>

						<div className="space-y-4">
							{/* Show services to be deleted */}
							<div className="max-h-40 overflow-y-auto space-y-2">
								{selectedIds.map((serviceId) => {
									const service = services.find((s) => s.id === serviceId);
									return service ? (
										<div
											key={serviceId}
											className="flex items-center space-x-2 text-sm"
										>
											<span className="px-2 py-1 text-xs bg-secondary rounded">
												{service.type}
											</span>
											<span>{service.name}</span>
										</div>
									) : null;
								})}
							</div>

							{/* Volume deletion option for compose services */}
							{(() => {
								const servicesWithVolumeSupport = selectedIds.filter(
									(serviceId) => {
										const service = services.find((s) => s.id === serviceId);
										// Currently only compose services support volume deletion
										return service?.type === "compose";
									},
								);

								if (servicesWithVolumeSupport.length === 0) return null;

								return (
									<div className="space-y-2">
										<div className="flex items-center space-x-2">
											<Checkbox
												id="deleteVolumes"
												checked={deleteVolumes}
												onCheckedChange={(checked) =>
													setDeleteVolumes(checked === true)
												}
											/>
											<label
												htmlFor="deleteVolumes"
												className="text-sm font-medium"
											>
												Delete volumes associated with services
											</label>
										</div>
										<p className="text-xs text-muted-foreground">
											Volume deletion is available for:{" "}
											{servicesWithVolumeSupport.length} compose service
											{servicesWithVolumeSupport.length !== 1 ? "s" : ""}
										</p>
									</div>
								);
							})()}
						</div>

						<DialogFooter>
							<Button
								variant="outline"
								onClick={() => {
									setIsBulkDeleteDialogOpen(false);
									setDeleteVolumes(false); // Reset checkbox
								}}
							>
								Cancel
							</Button>
							<Button
								variant="destructive"
								onClick={() => {
									handleBulkDelete(deleteVolumes);
									setIsBulkDeleteDialogOpen(false);
									setDeleteVolumes(false); // Reset checkbox
								}}
								disabled={isBulkActionLoading}
							>
								Delete Services
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			</DropdownMenuContent>
		</DropdownMenu>
	);
};

export const CreateServiceMenu = ({
	projectName,
	projectId,
	environmentId,
	label = "Create Service",
	size = "default",
}: {
	projectName?: string;
	/** When given, "Application" opens the create wizard instead of the dialog. */
	projectId?: string;
	environmentId: string;
	label?: ReactNode;
	size?: "default" | "sm";
}) => (
	<DropdownMenu>
		<DropdownMenuTrigger asChild>
			<Button size={size}>
				<PlusIcon className="h-4 w-4" />
				{label}
				{size === "sm" && <ChevronDown className="opacity-70" />}
			</Button>
		</DropdownMenuTrigger>
		<DropdownMenuContent className="w-[200px] space-y-2" align="end">
			<DropdownMenuLabel className="text-sm font-normal">
				Actions
			</DropdownMenuLabel>
			<DropdownMenuSeparator />
			{projectId ? (
				<DropdownMenuItem asChild className="cursor-pointer space-x-3">
					<Link
						to="/dashboard/project/$projectId/environment/$environmentId/create/application"
						params={{ projectId, environmentId }}
					>
						<Folder className="size-4 text-muted-foreground" />
						<span>Application</span>
					</Link>
				</DropdownMenuItem>
			) : (
				<AddApplication
					projectName={projectName}
					environmentId={environmentId}
				/>
			)}
			<AddDatabase projectName={projectName} environmentId={environmentId} />
			<AddCompose projectName={projectName} environmentId={environmentId} />
			<AddTemplate environmentId={environmentId} />
			<AddAiAssistant projectName={projectName} environmentId={environmentId} />
			<AddImport projectName={projectName} environmentId={environmentId} />
		</DropdownMenuContent>
	</DropdownMenu>
);
