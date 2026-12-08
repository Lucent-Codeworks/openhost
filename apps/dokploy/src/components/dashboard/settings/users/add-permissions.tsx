import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfToggle } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api, type RouterOutputs } from "~/utils/api";


/** Shape returned by project.allForPermissions (admin only). Used for the permissions UI. */
type ProjectForPermissions =
	RouterOutputs["project"]["allForPermissions"][number];
type EnvironmentForPermissions = ProjectForPermissions["environments"][number];

type Environment = EnvironmentForPermissions;

export type Services = {
	appName: string;
	serverId?: string | null;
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
	assignedTo?: string | null;
};

export const extractServices = (data: Environment | undefined) => {
	const applications: Services[] = (data?.applications?.map((item) => ({
		appName: item.appName,
		name: item.name,
		type: "application",
		id: item.applicationId,
		createdAt: item.createdAt,
		status: item.applicationStatus,
		description: item.description,
		serverId: item.serverId,
		assignedTo: item.assignedTo,
	})) ?? []) as Services[];

	const mariadb: Services[] =
		data?.mariadb.map((item) => ({
			appName: item.appName,
			name: item.name,
			type: "mariadb",
			id: item.mariadbId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			assignedTo: item.assignedTo,
		})) || [];

	const postgres: Services[] =
		data?.postgres.map((item) => ({
			appName: item.appName,
			name: item.name,
			type: "postgres",
			id: item.postgresId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			assignedTo: item.assignedTo,
		})) || [];

	const mongo: Services[] =
		data?.mongo.map((item) => ({
			appName: item.appName,
			name: item.name,
			type: "mongo",
			id: item.mongoId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			assignedTo: item.assignedTo,
		})) || [];

	const redis: Services[] =
		data?.redis.map((item) => ({
			appName: item.appName,
			name: item.name,
			type: "redis",
			id: item.redisId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			assignedTo: item.assignedTo,
		})) || [];

	const mysql: Services[] =
		data?.mysql.map((item) => ({
			appName: item.appName,
			name: item.name,
			type: "mysql",
			id: item.mysqlId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			assignedTo: item.assignedTo,
		})) || [];

	const compose: Services[] = (data?.compose?.map((item) => ({
		appName: item.appName,
		name: item.name,
		type: "compose",
		id: item.composeId,
		createdAt: item.createdAt,
		status: item.composeStatus,
		description: item.description,
		serverId: item.serverId,
		assignedTo: item.assignedTo,
	})) ?? []) as Services[];

	const libsql: Services[] =
		data?.libsql?.map((item) => ({
			appName: item.appName,
			name: item.name,
			type: "libsql" as const,
			id: item.libsqlId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			assignedTo: item.assignedTo,
		})) || [];

	applications.push(
		...mysql,
		...redis,
		...mongo,
		...postgres,
		...mariadb,
		...compose,
		...libsql,
	);

	applications.sort((a, b) => {
		return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
	});

	return applications;
};

const addPermissions = z.object({
	accessedProjects: z.array(z.string()).optional(),
	accessedEnvironments: z.array(z.string()).optional(),
	accessedServices: z.array(z.string()).optional(),
	accessedGitProviders: z.array(z.string()).optional(),
	accessedServers: z.array(z.string()).optional(),
	canCreateProjects: z.boolean().optional().default(false),
	canCreateServices: z.boolean().optional().default(false),
	canDeleteProjects: z.boolean().optional().default(false),
	canDeleteServices: z.boolean().optional().default(false),
	canDeleteEnvironments: z.boolean().optional().default(false),
	canAccessToTraefikFiles: z.boolean().optional().default(false),
	canAccessToDocker: z.boolean().optional().default(false),
	canAccessToAPI: z.boolean().optional().default(false),
	canAccessToSSHKeys: z.boolean().optional().default(false),
	canAccessToGitProviders: z.boolean().optional().default(false),
	canCreateEnvironments: z.boolean().optional().default(false),
});

type AddPermissions = z.infer<typeof addPermissions>;

const CAPABILITIES = [
	{
		name: "canCreateProjects",
		label: "Create projects",
		description: "Allow the user to create projects.",
	},
	{
		name: "canDeleteProjects",
		label: "Delete projects",
		description: "Allow the user to delete projects.",
	},
	{
		name: "canCreateServices",
		label: "Create services",
		description: "Allow the user to create services.",
	},
	{
		name: "canDeleteServices",
		label: "Delete services",
		description: "Allow the user to delete services.",
	},
	{
		name: "canCreateEnvironments",
		label: "Create environments",
		description: "Allow the user to create environments.",
	},
	{
		name: "canDeleteEnvironments",
		label: "Delete environments",
		description: "Allow the user to delete environments.",
	},
	{
		name: "canAccessToTraefikFiles",
		label: "Access Traefik files",
		description: "Allow the user to open the Traefik files tab.",
	},
	{
		name: "canAccessToDocker",
		label: "Access Docker",
		description: "Allow the user to open the Docker tab.",
	},
	{
		name: "canAccessToAPI",
		label: "Access the API and CLI",
		description: "Allow the user to use the API and CLI.",
	},
	{
		name: "canAccessToSSHKeys",
		label: "Access SSH keys",
		description: "Allow the user to open the SSH keys section.",
	},
	{
		name: "canAccessToGitProviders",
		label: "Access Git providers",
		description: "Allow the user to open the Git providers section.",
	},
] as const;

const without = (list: string[], remove: string[]) =>
	list.filter((id) => !remove.includes(id));

const withId = (list: string[], id: string) =>
	list.includes(id) ? list : [...list, id];

const EmptyNote = ({ children }: { children: ReactNode }) => (
	<Box variant="small" color="text-body-secondary">
		{children}
	</Box>
);

interface Props {
	userId: string;
	role?: string;
	/** Controlled mode, for opening from a ButtonDropdown item. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** The element that opens the modal; defaults to an "Edit permissions" button. */
	children?: ReactNode;
}

export const AddUserPermissions = ({
	userId,
	role,
	open,
	onOpenChange,
	children,
}: Props) => {
	const isCustomRole = !!role && !["owner", "admin", "member"].includes(role);
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const { data: projects } = api.project.allForPermissions.useQuery(undefined, {
		enabled: isOpen,
	});

	const { data: gitProviders } = api.gitProvider.allForPermissions.useQuery(
		undefined,
		{
			enabled: isOpen,
		},
	);

	const { data: servers } = api.server.allForPermissions.useQuery(undefined, {
		enabled: isOpen,
	});

	const { data, refetch } = api.user.one.useQuery(
		{
			userId,
		},
		{
			enabled: !!userId,
		},
	);

	const { mutateAsync, isError, error, isPending } =
		api.user.assignPermissions.useMutation();

	const form = useForm({
		defaultValues: {
			accessedProjects: [],
			accessedEnvironments: [],
			accessedServices: [],
			accessedGitProviders: [],
			accessedServers: [],
			canDeleteEnvironments: false,
			canCreateProjects: false,
			canCreateServices: false,
			canDeleteProjects: false,
			canDeleteServices: false,
			canAccessToTraefikFiles: false,
			canAccessToDocker: false,
			canAccessToAPI: false,
			canAccessToSSHKeys: false,
			canAccessToGitProviders: false,
			canCreateEnvironments: false,
		},
		resolver: zodResolver(addPermissions),
	});

	useEffect(() => {
		if (data && isOpen) {
			form.reset({
				accessedProjects: data.accessedProjects || [],
				accessedEnvironments: data.accessedEnvironments || [],
				accessedServices: data.accessedServices || [],
				accessedGitProviders: data.accessedGitProviders || [],
				accessedServers: data.accessedServers || [],
				canCreateProjects: data.canCreateProjects,
				canCreateServices: data.canCreateServices,
				canDeleteProjects: data.canDeleteProjects,
				canDeleteServices: data.canDeleteServices,
				canDeleteEnvironments: data.canDeleteEnvironments || false,
				canAccessToTraefikFiles: data.canAccessToTraefikFiles,
				canAccessToDocker: data.canAccessToDocker,
				canAccessToAPI: data.canAccessToAPI,
				canAccessToSSHKeys: data.canAccessToSSHKeys,
				canAccessToGitProviders: data.canAccessToGitProviders,
				canCreateEnvironments: data.canCreateEnvironments,
			});
		}
	}, [form, form.reset, data, isOpen]);

	const [
		accessedProjects = [],
		accessedEnvironments = [],
		accessedServices = [],
		accessedGitProviders = [],
		accessedServers = [],
	] = useWatch({
		control: form.control,
		name: [
			"accessedProjects",
			"accessedEnvironments",
			"accessedServices",
			"accessedGitProviders",
			"accessedServers",
		],
	}) as (string[] | undefined)[];

	const setList = (
		name:
			| "accessedProjects"
			| "accessedEnvironments"
			| "accessedServices"
			| "accessedGitProviders"
			| "accessedServers",
		value: string[],
	) => form.setValue(name, value as never, { shouldDirty: true });

	type Project = NonNullable<typeof projects>[number];
	type Env = Project["environments"][number];

	// Unchecking a parent drops everything inside it; checking a child selects
	// its parents, since access to a service is useless without its project.
	const toggleProject = (project: Project, checked: boolean) => {
		if (checked) {
			setList("accessedProjects", withId(accessedProjects, project.projectId));
			return;
		}
		setList("accessedProjects", without(accessedProjects, [project.projectId]));
		setList(
			"accessedEnvironments",
			without(
				accessedEnvironments,
				project.environments.map((env) => env.environmentId),
			),
		);
		setList(
			"accessedServices",
			without(
				accessedServices,
				project.environments.flatMap((env) =>
					extractServices(env).map((service) => service.id),
				),
			),
		);
	};

	const toggleEnvironment = (project: Project, env: Env, checked: boolean) => {
		if (checked) {
			setList(
				"accessedEnvironments",
				withId(accessedEnvironments, env.environmentId),
			);
			setList("accessedProjects", withId(accessedProjects, project.projectId));
			return;
		}
		setList(
			"accessedEnvironments",
			without(accessedEnvironments, [env.environmentId]),
		);
		setList(
			"accessedServices",
			without(
				accessedServices,
				extractServices(env).map((service) => service.id),
			),
		);
	};

	const toggleService = (
		project: Project,
		env: Env,
		serviceId: string,
		checked: boolean,
	) => {
		if (checked) {
			setList("accessedServices", withId(accessedServices, serviceId));
			setList(
				"accessedEnvironments",
				withId(accessedEnvironments, env.environmentId),
			);
			setList("accessedProjects", withId(accessedProjects, project.projectId));
			return;
		}
		setList("accessedServices", without(accessedServices, [serviceId]));
	};

	const toggleIn = (
		name: "accessedGitProviders" | "accessedServers",
		list: string[],
		id: string,
		checked: boolean,
	) => setList(name, checked ? withId(list, id) : without(list, [id]));

	const onSubmit = async (data: AddPermissions) => {
		await mutateAsync({
			id: userId,
			canCreateServices: data.canCreateServices,
			canCreateProjects: data.canCreateProjects,
			canDeleteServices: data.canDeleteServices,
			canDeleteProjects: data.canDeleteProjects,
			canDeleteEnvironments: data.canDeleteEnvironments,
			canAccessToTraefikFiles: data.canAccessToTraefikFiles,
			accessedProjects: data.accessedProjects || [],
			accessedEnvironments: data.accessedEnvironments || [],
			accessedServices: data.accessedServices || [],
			accessedGitProviders: data.accessedGitProviders || [],
			accessedServers: data.accessedServers || [],
			canAccessToDocker: data.canAccessToDocker,
			canAccessToAPI: data.canAccessToAPI,
			canAccessToSSHKeys: data.canAccessToSSHKeys,
			canAccessToGitProviders: data.canAccessToGitProviders,
			canCreateEnvironments: data.canCreateEnvironments,
		})
			.then(async () => {
				notify("success", { header: "Updated permissions" });
				refetch();
				setIsOpen(false);
			})
			.catch(() => {
				// The mutation error is shown in the modal.
			});
	};

	const submit = form.handleSubmit(onSubmit);

	return (
		<>
			{open === undefined && (
				<Trigger onOpen={() => setIsOpen(true)}>
					{children ?? <Button>Edit permissions</Button>}
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				size="large"
				header={
					<Header description="Choose what this user can do and which resources they can access.">
						Edit permissions
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel="Save changes"
						onPrimary={() => void submit()}
						loading={isPending}
					/>
				}
			>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void submit();
					}}
				>
					<SpaceBetween size="l">
						{isError && (
							<Alert type="error" header="Couldn't update the permissions">
								{error?.message}
							</Alert>
						)}
						{isCustomRole ? (
							<Alert type="info">
								This user has a custom role, which defines their capabilities.
								You can still choose which projects, environments and services
								they can access below.
							</Alert>
						) : (
							<SpaceBetween size="m">
								<Header variant="h3">Capabilities</Header>
								<ColumnLayout columns={2}>
									{CAPABILITIES.map((capability) => (
										<RhfToggle
											key={capability.name}
											control={form.control}
											name={capability.name}
											label={capability.label}
											description={capability.description}
										/>
									))}
								</ColumnLayout>
							</SpaceBetween>
						)}

						<SpaceBetween size="m">
							<Header
								variant="h3"
								description="Choose the projects, environments and services the user can access."
							>
								Projects
							</Header>
							{projects?.length === 0 && (
								<EmptyNote>No projects found.</EmptyNote>
							)}
							{projects?.map((project) => (
								<SpaceBetween key={project.projectId} size="xs">
									<Checkbox
										checked={accessedProjects.includes(project.projectId)}
										onChange={({ detail }) =>
											toggleProject(project, detail.checked)
										}
									>
										<Box fontWeight="bold">{project.name}</Box>
									</Checkbox>
									<div className="pl-6">
										<SpaceBetween size="xs">
											{project.environments.length === 0 && (
												<EmptyNote>No environments found.</EmptyNote>
											)}
											{project.environments.map((environment) => {
												const services = extractServices(environment);
												return (
													<SpaceBetween
														key={environment.environmentId}
														size="xxs"
													>
														<Checkbox
															checked={accessedEnvironments.includes(
																environment.environmentId,
															)}
															onChange={({ detail }) =>
																toggleEnvironment(
																	project,
																	environment,
																	detail.checked,
																)
															}
															description={`${services.length} ${services.length === 1 ? "service" : "services"}`}
														>
															{environment.name}
														</Checkbox>
														<div className="pl-6">
															<SpaceBetween size="xxs">
																{services.length === 0 && (
																	<EmptyNote>No services found.</EmptyNote>
																)}
																{services.map((service) => (
																	<Checkbox
																		key={service.id}
																		checked={accessedServices.includes(
																			service.id,
																		)}
																		onChange={({ detail }) =>
																			toggleService(
																				project,
																				environment,
																				service.id,
																				detail.checked,
																			)
																		}
																	>
																		{service.name}{" "}
																		<Box
																			variant="span"
																			color="text-body-secondary"
																		>
																			({service.type})
																		</Box>
																	</Checkbox>
																))}
															</SpaceBetween>
														</div>
													</SpaceBetween>
												);
											})}
										</SpaceBetween>
									</div>
								</SpaceBetween>
							))}
						</SpaceBetween>

						<SpaceBetween size="m">
							<Header
								variant="h3"
								description="Choose the Git providers the user can access."
							>
								Git providers
							</Header>
							{gitProviders?.length === 0 && (
								<EmptyNote>No Git providers found.</EmptyNote>
							)}
							{gitProviders?.map((provider) => (
								<Checkbox
									key={provider.gitProviderId}
									checked={accessedGitProviders.includes(
										provider.gitProviderId,
									)}
									onChange={({ detail }) =>
										toggleIn(
											"accessedGitProviders",
											accessedGitProviders,
											provider.gitProviderId,
											detail.checked,
										)
									}
									description={provider.providerType}
								>
									{provider.name}
								</Checkbox>
							))}
						</SpaceBetween>

						<SpaceBetween size="m">
							<Header
								variant="h3"
								description="Choose the servers the user can access."
							>
								Servers
							</Header>
							{servers?.length === 0 && (
								<EmptyNote>No servers found.</EmptyNote>
							)}
							{servers?.map((server) => (
								<Checkbox
									key={server.serverId}
									checked={accessedServers.includes(server.serverId)}
									onChange={({ detail }) =>
										toggleIn(
											"accessedServers",
											accessedServers,
											server.serverId,
											detail.checked,
										)
									}
									description={`${server.ipAddress} · ${server.serverType}`}
								>
									{server.name}
								</Checkbox>
							))}
						</SpaceBetween>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
