import { useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronDown, Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { ShowClusterSettings } from "~/components/dashboard/application/advanced/cluster/show-cluster-settings";
import { ShowHighAvailability } from "~/components/dashboard/application/advanced/cluster/show-high-availability";
import { AddCommand } from "~/components/dashboard/application/advanced/general/add-command";
import { HandlePorts } from "~/components/dashboard/application/advanced/ports/handle-ports";
import { HandleRedirect } from "~/components/dashboard/application/advanced/redirects/handle-redirect";
import { HandleSecurity } from "~/components/dashboard/application/advanced/security/handle-security";
import { ShowBuildServer } from "~/components/dashboard/application/advanced/show-build-server";
import { ShowResources } from "~/components/dashboard/application/advanced/show-resources";
import { ShowTraefikConfig } from "~/components/dashboard/application/advanced/traefik/show-traefik-config";
import { AddVolumes } from "~/components/dashboard/application/advanced/volumes/add-volumes";
import { UpdateVolume } from "~/components/dashboard/application/advanced/volumes/update-volume";
import { AssignNetworks } from "~/components/dashboard/networks/assign-networks";
import { DialogAction } from "~/components/shared/dialog-action";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { cn } from "~/lib/utils";
import { api, type RouterOutputs } from "~/utils/api";
import { Container, ContainerHeader } from "../container";
import { notify } from "../notify";
import { type ResourceColumn, ResourceTable } from "../resource-table";

const ROUTE =
	"/dashboard/project/$projectId/environment/$environmentId/services/application/$applicationId";

type Application = RouterOutputs["application"]["one"];
type Port = Application["ports"][number];
type Redirect = Application["redirects"][number];
type BasicAuth = Application["security"][number];
type Mount = Application["mounts"][number];

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

const keepMenuOpen = (event: Event) => event.preventDefault();

const mono = (value: ReactNode) => (
	<code className="break-all font-mono text-xs">{value}</code>
);

type SettingsTableProps<T> = {
	tableId: string;
	title: string;
	noun: string;
	description: ReactNode;
	items: T[];
	columns: ResourceColumn<T>[];
	getRowId: (item: T) => string;
	describe: (item: T) => string;
	canEdit: boolean;
	canDelete: boolean;
	renderCreate: (trigger: ReactNode) => ReactNode;
	renderEdit: (item: T, trigger: ReactNode) => ReactNode;
	onDelete: (item: T) => Promise<unknown>;
	/** Set when changes only take effect after a redeploy. */
	needsRedeploy?: boolean;
};

/** A list of settings rows with Add, and Edit and Delete for the selected row. */
function SettingsTable<T>({
	tableId,
	title,
	noun,
	description,
	items,
	columns,
	getRowId,
	describe,
	canEdit,
	canDelete,
	renderCreate,
	renderEdit,
	onDelete,
	needsRedeploy,
}: SettingsTableProps<T>) {
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const selected = items.find((item) => getRowId(item) === selectedId);

	return (
		<Container
			disableContentPadding
			header={
				<ContainerHeader
					title={title}
					counter={items.length}
					description={
						<>
							{description}
							{needsRedeploy && " Changes apply from the next deployment."}
						</>
					}
					actions={
						<>
							{(canEdit || canDelete) && (
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button variant="outline" size="sm" disabled={!selected}>
											Actions
											<ChevronDown className="opacity-70" />
										</Button>
									</DropdownMenuTrigger>
									{selected && (
										<DropdownMenuContent align="end" className="w-48">
											{canEdit &&
												renderEdit(
													selected,
													<DropdownMenuItem onSelect={keepMenuOpen}>
														Edit
													</DropdownMenuItem>,
												)}
											{canDelete && (
												<>
													{canEdit && <DropdownMenuSeparator />}
													<DialogAction
														title={`Delete ${describe(selected)}?`}
														description={
															needsRedeploy
																? "It stays in effect until the next deployment."
																: "This takes effect straight away."
														}
														type="destructive"
														onClick={async () => {
															try {
																await onDelete(selected);
																setSelectedId(null);
																notify("success", {
																	header: `${describe(selected)} deleted`,
																});
															} catch (error) {
																notify("error", {
																	header: `Couldn't delete ${describe(selected)}`,
																	content: errorMessage(error),
																});
															}
														}}
													>
														<DropdownMenuItem
															onSelect={keepMenuOpen}
															variant="destructive"
														>
															Delete
														</DropdownMenuItem>
													</DialogAction>
												</>
											)}
										</DropdownMenuContent>
									)}
								</DropdownMenu>
							)}
							{canEdit &&
								renderCreate(
									<Button size="sm">
										<Plus aria-hidden />
										Add {noun}
									</Button>,
								)}
						</>
					}
				/>
			}
		>
			<ResourceTable
				tableId={tableId}
				ariaLabel={title}
				items={items}
				columns={columns}
				getRowId={getRowId}
				selection={{ mode: "single", selectedId, onChange: setSelectedId }}
				empty={
					<div className="py-6 text-center text-sm text-muted-foreground">
						No {noun}s.
					</div>
				}
			/>
		</Container>
	);
}

const useRefresh = (applicationId: string) => {
	const utils = api.useUtils();
	return () => utils.application.one.invalidate({ applicationId });
};

const PortsTable = ({
	application,
	canEdit,
}: {
	application: Application;
	canEdit: boolean;
}) => {
	const { applicationId } = application;
	const refresh = useRefresh(applicationId);
	const remove = api.port.delete.useMutation();
	return (
		<SettingsTable<Port>
			tableId="application-ports"
			title="Published ports"
			noun="port"
			description="Ports opened on the server's own address, for traffic that doesn't go through a domain, such as TCP or UDP services."
			items={application.ports}
			getRowId={(p) => p.portId}
			describe={(p) => `port ${p.publishedPort}`}
			columns={[
				{
					id: "published",
					header: "Server port",
					isRowHeader: true,
					sortValue: (p) => p.publishedPort,
					cell: (p) => mono(p.publishedPort),
				},
				{
					id: "target",
					header: "Container port",
					sortValue: (p) => p.targetPort,
					cell: (p) => mono(p.targetPort),
				},
				{
					id: "protocol",
					header: "Protocol",
					cell: (p) => p.protocol.toUpperCase(),
				},
				{
					id: "mode",
					header: "Mode",
					cell: (p) =>
						p.publishMode === "host"
							? "Host, on the node running it"
							: "Ingress, on every node",
				},
			]}
			canEdit={canEdit}
			canDelete={canEdit}
			renderCreate={(trigger) => (
				<HandlePorts applicationId={applicationId} trigger={trigger} />
			)}
			renderEdit={(p, trigger) => (
				<HandlePorts
					applicationId={applicationId}
					portId={p.portId}
					trigger={trigger}
				/>
			)}
			onDelete={async (p) => {
				await remove.mutateAsync({ portId: p.portId });
				await refresh();
			}}
			needsRedeploy
		/>
	);
};

const RedirectsTable = ({
	application,
	canEdit,
}: {
	application: Application;
	canEdit: boolean;
}) => {
	const { applicationId } = application;
	const refresh = useRefresh(applicationId);
	const remove = api.redirects.delete.useMutation();
	return (
		<SettingsTable<Redirect>
			tableId="application-redirects"
			title="Redirects"
			noun="redirect"
			description="Regular-expression redirects applied by Traefik on every domain, such as www to the bare domain."
			items={application.redirects}
			getRowId={(r) => r.redirectId}
			describe={(r) => `the redirect from ${r.regex}`}
			columns={[
				{
					id: "from",
					header: "From",
					isRowHeader: true,
					cell: (r) => mono(r.regex),
				},
				{ id: "to", header: "To", cell: (r) => mono(r.replacement) },
				{
					id: "type",
					header: "Type",
					cell: (r) => (r.permanent ? "Permanent" : "Temporary"),
				},
			]}
			canEdit={canEdit}
			canDelete={canEdit}
			renderCreate={(trigger) => (
				<HandleRedirect applicationId={applicationId} trigger={trigger} />
			)}
			renderEdit={(r, trigger) => (
				<HandleRedirect
					applicationId={applicationId}
					redirectId={r.redirectId}
					trigger={trigger}
				/>
			)}
			onDelete={async (r) => {
				await remove.mutateAsync({ redirectId: r.redirectId });
				await refresh();
			}}
		/>
	);
};

const BasicAuthTable = ({
	application,
	canEdit,
}: {
	application: Application;
	canEdit: boolean;
}) => {
	const { applicationId } = application;
	const refresh = useRefresh(applicationId);
	const remove = api.security.delete.useMutation();
	return (
		<SettingsTable<BasicAuth>
			tableId="application-basic-auth"
			title="Basic authentication"
			noun="user"
			description="When there's at least one user, every domain asks for a username and password before showing the application."
			items={application.security}
			getRowId={(s) => s.securityId}
			describe={(s) => s.username}
			columns={[
				{
					id: "username",
					header: "Username",
					isRowHeader: true,
					sortValue: (s) => s.username,
					cell: (s) => mono(s.username),
				},
				{
					id: "password",
					header: "Password",
					cell: () => (
						<span aria-label="Hidden" className="text-muted-foreground">
							••••••••
						</span>
					),
				},
			]}
			canEdit={canEdit}
			canDelete={canEdit}
			renderCreate={(trigger) => (
				<HandleSecurity applicationId={applicationId} trigger={trigger} />
			)}
			renderEdit={(s, trigger) => (
				<HandleSecurity
					applicationId={applicationId}
					securityId={s.securityId}
					trigger={trigger}
				/>
			)}
			onDelete={async (s) => {
				await remove.mutateAsync({ securityId: s.securityId });
				await refresh();
			}}
		/>
	);
};

const MOUNT_TYPE: Record<Mount["type"], string> = {
	volume: "Docker volume",
	bind: "Host folder",
	file: "File",
};

const VolumesTable = ({ application }: { application: Application }) => {
	const { applicationId } = application;
	const { data: permissions } = api.user.getPermissions.useQuery();
	const refresh = useRefresh(applicationId);
	const remove = api.mounts.remove.useMutation();
	if (!permissions?.volume.read) return null;
	return (
		<SettingsTable<Mount>
			tableId="application-mounts"
			title="Volumes and mounts"
			noun="mount"
			description="Storage that outlives the container: named volumes, host folders and generated files."
			items={application.mounts}
			getRowId={(m) => m.mountId}
			describe={(m) => `the mount at ${m.mountPath}`}
			columns={[
				{
					id: "mountPath",
					header: "Mounted at",
					isRowHeader: true,
					sortValue: (m) => m.mountPath,
					cell: (m) => mono(m.mountPath),
				},
				{
					id: "type",
					header: "Type",
					sortValue: (m) => m.type,
					cell: (m) => MOUNT_TYPE[m.type],
				},
				{
					id: "source",
					header: "Source",
					cell: (m) =>
						m.type === "volume"
							? mono(m.volumeName)
							: m.type === "bind"
								? mono(m.hostPath)
								: mono(m.filePath),
				},
			]}
			canEdit={!!permissions.volume.create}
			canDelete={!!permissions.volume.delete}
			renderCreate={(trigger) => (
				<AddVolumes
					serviceId={applicationId}
					serviceType="application"
					refetch={refresh}
					trigger={trigger}
				/>
			)}
			renderEdit={(m, trigger) => (
				<UpdateVolume
					mountId={m.mountId}
					type={m.type}
					serviceType="application"
					refetch={refresh}
					trigger={trigger}
				/>
			)}
			onDelete={async (m) => {
				await remove.mutateAsync({ mountId: m.mountId });
				await refresh();
			}}
			needsRedeploy
		/>
	);
};

const SECTIONS = [
	{ id: "runtime", label: "Runtime" },
	{ id: "scaling", label: "Scaling and cluster" },
	{ id: "build", label: "Build server" },
	{ id: "storage", label: "Storage" },
	{ id: "networking", label: "Networking" },
	{ id: "security", label: "Access" },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

const isSection = (value: string | undefined): value is SectionId =>
	SECTIONS.some((s) => s.id === value);

export const AdvancedPanel = ({
	application,
}: {
	application: Application;
}) => {
	const { applicationId } = application;
	const search = useSearch({ from: ROUTE });
	const navigate = useNavigate({ from: ROUTE });
	const section: SectionId = isSection(search.section)
		? search.section
		: "runtime";
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canEdit = !!permissions?.service.create;

	return (
		<div className="flex flex-col gap-4 lg:flex-row lg:items-start">
			<nav
				aria-label="Advanced settings"
				className="flex shrink-0 gap-1 overflow-x-auto lg:sticky lg:top-(--topbar-offset) lg:w-48 lg:flex-col"
			>
				{SECTIONS.map((s) => (
					<button
						key={s.id}
						type="button"
						aria-current={s.id === section ? "page" : undefined}
						onClick={() =>
							navigate({
								search: (prev) => ({ ...prev, section: s.id }),
								replace: true,
							})
						}
						className={cn(
							"whitespace-nowrap rounded-md px-3 py-1.5 text-left text-sm hover:bg-muted",
							s.id === section &&
								"bg-muted font-semibold text-foreground lg:border-l-2 lg:border-primary lg:rounded-l-none",
						)}
					>
						{s.label}
					</button>
				))}
			</nav>

			<div className="flex min-w-0 flex-1 flex-col gap-4">
				{section === "runtime" && (
					<>
						<AddCommand applicationId={applicationId} />
						<ShowResources id={applicationId} type="application" />
					</>
				)}
				{section === "scaling" && (
					<>
						<ShowHighAvailability applicationId={applicationId} />
						<ShowClusterSettings id={applicationId} type="application" />
					</>
				)}
				{section === "build" && (
					<ShowBuildServer applicationId={applicationId} />
				)}
				{section === "storage" && <VolumesTable application={application} />}
				{section === "networking" && (
					<>
						<PortsTable application={application} canEdit={canEdit} />
						<RedirectsTable application={application} canEdit={canEdit} />
						<AssignNetworks id={applicationId} type="application" />
						<ShowTraefikConfig applicationId={applicationId} />
					</>
				)}
				{section === "security" && (
					<BasicAuthTable application={application} canEdit={canEdit} />
				)}
			</div>
		</div>
	);
};
