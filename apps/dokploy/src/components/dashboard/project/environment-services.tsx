import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import ButtonDropdown, {
	type ButtonDropdownProps,
} from "@cloudscape-design/components/button-dropdown";
import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { AddAiAssistant } from "~/components/dashboard/project/add-ai-assistant";
import { AddCompose } from "~/components/dashboard/project/add-compose";
import { AddDatabase } from "~/components/dashboard/project/add-database";
import { AddImport } from "~/components/dashboard/project/add-import";
import { AddTemplate } from "~/components/dashboard/project/add-template";
import { DuplicateProject } from "~/components/dashboard/project/duplicate-project";
import { ModalFooter } from "~/components/kit/modal-footer";
import { DialogAction } from "~/components/shared/dialog-action";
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
	<ul>
		{failures.slice(0, MAX_LISTED_FAILURES).map((failure) => (
			<li key={failure.id}>
				<b>{failure.name}</b>: {failure.reason}
			</li>
		))}
		{failures.length > MAX_LISTED_FAILURES && (
			<li>and {failures.length - MAX_LISTED_FAILURES} more</li>
		)}
	</ul>
);

type Dialog = "start" | "stop" | "deploy" | "move" | "delete" | "duplicate";

type BulkServiceActionsProps = {
	environmentId: string;
	/** The services the selection is resolved against. */
	services: EnvironmentService[];
	selectedIds: string[];
	onClearSelection: () => void;
	onRefetch: () => void;
	label?: string;
};

export const BulkServiceActions = ({
	environmentId,
	services,
	selectedIds,
	onClearSelection,
	onRefetch,
	label = "Actions",
}: BulkServiceActionsProps) => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { runServiceAction } = useServiceActions();
	const [busy, setBusy] = useState(false);
	const [dialog, setDialog] = useState<Dialog | null>(null);

	const targets = services.filter((s) => selectedIds.includes(s.id));
	const running = targets.filter((s) => s.status === "running");
	const count = pluralServices(targets.length);

	const runBulkAction = async (
		action: BulkAction,
		options: { deleteVolumes?: boolean; targetEnvironmentId?: string } = {},
	) => {
		if (targets.length === 0) return;
		const words = BULK_WORDS[action];
		const id = notify("in-progress", {
			header: `${words.progress} ${count}`,
		});
		setBusy(true);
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
				header: `${succeeded} of ${count} ${words.done}`,
				content,
			});
		}
		onClearSelection();
		setBusy(false);
	};

	const items: ButtonDropdownProps.ItemOrGroup[] = [
		{ id: "deploy", text: "Deploy" },
		{ id: "start", text: "Start" },
		{ id: "stop", text: "Stop" },
		{ id: "move", text: "Move to another environment" },
		...(permissions?.service.delete
			? [
					{ id: "duplicate", text: "Duplicate" },
					{ id: "delete", text: "Delete" },
				]
			: []),
	];

	const closeDialog = (open: boolean) => {
		if (!open) setDialog(null);
	};

	return (
		<>
			<ButtonDropdown
				items={items}
				disabled={targets.length === 0}
				loading={busy}
				onItemClick={({ detail }) => setDialog(detail.id as Dialog)}
			>
				{label}
			</ButtonDropdown>
			<DialogAction
				open={dialog === "deploy"}
				onOpenChange={closeDialog}
				title={`Deploy ${count}?`}
				description="Each selected service is redeployed and restarted."
				confirmLabel="Deploy"
				onClick={() => {
					setDialog(null);
					runBulkAction("deploy");
				}}
			/>
			<DialogAction
				open={dialog === "start"}
				onOpenChange={closeDialog}
				title={`Start ${count}?`}
				confirmLabel="Start"
				onClick={() => {
					setDialog(null);
					runBulkAction("start");
				}}
			/>
			<DialogAction
				open={dialog === "stop"}
				onOpenChange={closeDialog}
				title={`Stop ${count}?`}
				description="Stopped services don't serve traffic until started again."
				confirmLabel="Stop"
				onClick={() => {
					setDialog(null);
					runBulkAction("stop");
				}}
			/>
			<MoveServicesModal
				open={dialog === "move"}
				onOpenChange={closeDialog}
				environmentId={environmentId}
				count={count}
				onMove={(targetEnvironmentId) => {
					setDialog(null);
					runBulkAction("move", { targetEnvironmentId });
				}}
			/>
			<DeleteServicesModal
				open={dialog === "delete"}
				onOpenChange={closeDialog}
				services={targets}
				running={running}
				onDelete={(deleteVolumes) => {
					setDialog(null);
					runBulkAction("delete", { deleteVolumes });
				}}
			/>
			<DuplicateProject
				open={dialog === "duplicate"}
				onOpenChange={closeDialog}
				services={targets}
			/>
		</>
	);
};

const MoveServicesModal = ({
	open,
	onOpenChange,
	environmentId,
	count,
	onMove,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	environmentId: string;
	count: string;
	onMove: (targetEnvironmentId: string) => void;
}) => {
	const [projectId, setProjectId] = useState("");
	const [targetId, setTargetId] = useState("");
	const { data: projects } = api.project.all.useQuery(undefined, {
		enabled: open,
	});
	const { data: environments } = api.environment.byProjectId.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);

	const projectOptions = (projects ?? []).map((p) => ({
		value: p.projectId,
		label: p.name,
	}));
	const environmentOptions = (environments ?? [])
		.filter((e) => e.environmentId !== environmentId)
		.map((e) => ({ value: e.environmentId, label: e.name }));

	const close = () => {
		onOpenChange(false);
		setProjectId("");
		setTargetId("");
	};

	return (
		<Modal
			visible={open}
			onDismiss={close}
			header={
				<Header description="Services keep their settings and data.">
					Move {count}
				</Header>
			}
			footer={
				<ModalFooter
					onCancel={close}
					primaryLabel="Move"
					disabled={!targetId}
					onPrimary={() => {
						onMove(targetId);
						setProjectId("");
						setTargetId("");
					}}
				/>
			}
		>
			<SpaceBetween size="l">
				<FormField label="Project">
					<Select
						selectedOption={
							projectOptions.find((o) => o.value === projectId) ?? null
						}
						onChange={({ detail }) => {
							setProjectId(detail.selectedOption.value ?? "");
							setTargetId("");
						}}
						options={projectOptions}
						placeholder="Choose a project"
						filteringType="auto"
					/>
				</FormField>
				{projectId && (
					<FormField label="Environment">
						<Select
							selectedOption={
								environmentOptions.find((o) => o.value === targetId) ?? null
							}
							onChange={({ detail }) =>
								setTargetId(detail.selectedOption.value ?? "")
							}
							options={environmentOptions}
							placeholder="Choose an environment"
							empty="No other environments in this project"
						/>
					</FormField>
				)}
			</SpaceBetween>
		</Modal>
	);
};

const DeleteServicesModal = ({
	open,
	onOpenChange,
	services,
	running,
	onDelete,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	services: EnvironmentService[];
	running: EnvironmentService[];
	onDelete: (deleteVolumes: boolean) => void;
}) => {
	const [deleteVolumes, setDeleteVolumes] = useState(false);
	const composeCount = services.filter((s) => s.type === "compose").length;
	const close = () => {
		onOpenChange(false);
		setDeleteVolumes(false);
	};

	return (
		<Modal
			visible={open}
			onDismiss={close}
			header={`Delete ${pluralServices(services.length)}?`}
			footer={
				<ModalFooter
					onCancel={close}
					primaryLabel="Delete"
					disabled={running.length > 0}
					onPrimary={() => {
						onDelete(deleteVolumes);
						setDeleteVolumes(false);
					}}
				/>
			}
		>
			<SpaceBetween size="m">
				<Box variant="p">
					This can't be undone:{" "}
					{services.map((s) => `${s.name} (${s.type})`).join(", ")}.
				</Box>
				{running.length > 0 && (
					<Alert type="warning" header="Stop running services first">
						{running.map((s) => s.name).join(", ")}{" "}
						{running.length === 1 ? "is" : "are"} still running.
					</Alert>
				)}
				{composeCount > 0 && (
					<Checkbox
						checked={deleteVolumes}
						onChange={({ detail }) => setDeleteVolumes(detail.checked)}
						description={`Applies to ${composeCount} compose ${composeCount === 1 ? "service" : "services"}.`}
					>
						Also delete their volumes
					</Checkbox>
				)}
			</SpaceBetween>
		</Modal>
	);
};

type CreateDialog = "database" | "compose" | "template" | "ai" | "import";

export const CreateServiceMenu = ({
	projectName,
	projectId,
	environmentId,
	label = "Create service",
	variant = "primary",
}: {
	projectName?: string;
	projectId: string;
	environmentId: string;
	label?: string;
	variant?: ButtonDropdownProps.Variant;
}) => {
	const navigate = useNavigate();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const [dialog, setDialog] = useState<CreateDialog | null>(null);
	const setOpen = (open: boolean) => {
		if (!open) setDialog(null);
	};

	return (
		<>
			<ButtonDropdown
				variant={variant}
				items={[
					{ id: "application", text: "Application" },
					{ id: "database", text: "Database" },
					{ id: "compose", text: "Compose" },
					{ id: "template", text: "From a template" },
					...(permissions?.ai.read
						? [{ id: "ai", text: "With the AI assistant" }]
						: []),
					{ id: "import", text: "Import" },
				]}
				onItemClick={({ detail }) => {
					if (detail.id === "application") {
						navigate({
							to: "/dashboard/project/$projectId/environment/$environmentId/create/application",
							params: { projectId, environmentId },
						});
						return;
					}
					setDialog(detail.id as CreateDialog);
				}}
			>
				{label}
			</ButtonDropdown>
			<AddDatabase
				projectName={projectName}
				environmentId={environmentId}
				open={dialog === "database"}
				onOpenChange={setOpen}
			/>
			<AddCompose
				projectName={projectName}
				environmentId={environmentId}
				open={dialog === "compose"}
				onOpenChange={setOpen}
			/>
			<AddTemplate
				environmentId={environmentId}
				open={dialog === "template"}
				onOpenChange={setOpen}
			/>
			<AddAiAssistant
				environmentId={environmentId}
				open={dialog === "ai"}
				onOpenChange={setOpen}
			/>
			<AddImport
				projectName={projectName}
				environmentId={environmentId}
				open={dialog === "import"}
				onOpenChange={setOpen}
			/>
		</>
	);
};
