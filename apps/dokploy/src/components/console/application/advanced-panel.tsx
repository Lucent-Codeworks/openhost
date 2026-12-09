import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useNavigate, useSearch } from "@tanstack/react-router";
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
import { api, type RouterOutputs } from "~/utils/api";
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

const mono = (value: ReactNode) => <Box variant="code">{value}</Box>;

type ModalProps = { open: boolean; onOpenChange: (open: boolean) => void };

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
	renderCreate: (props: ModalProps) => ReactNode;
	renderEdit: (item: T, props: ModalProps) => ReactNode;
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
	const [dialog, setDialog] = useState<"create" | "edit" | "delete" | null>(
		null,
	);
	const selected = items.find((item) => getRowId(item) === selectedId);
	const modalProps = (name: NonNullable<typeof dialog>) => ({
		open: dialog === name,
		onOpenChange: (open: boolean) => setDialog(open ? name : null),
	});

	return (
		<>
			<ResourceTable
				tableId={tableId}
				ariaLabel={title}
				variant="container"
				header={
					<Header
						counter={`(${items.length})`}
						description={
							<>
								{description}
								{needsRedeploy && " Changes apply from the next deployment."}
							</>
						}
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								{(canEdit || canDelete) && (
									<ButtonDropdown
										disabled={!selected}
										items={[
											{ id: "edit", text: "Edit", disabled: !canEdit },
											{ id: "delete", text: "Delete", disabled: !canDelete },
										]}
										onItemClick={({ detail }) =>
											setDialog(detail.id as "edit" | "delete")
										}
									>
										Actions
									</ButtonDropdown>
								)}
								{canEdit && (
									<Button onClick={() => setDialog("create")}>
										Add {noun}
									</Button>
								)}
							</SpaceBetween>
						}
					>
						{title}
					</Header>
				}
				items={items}
				columns={columns}
				getRowId={getRowId}
				selection={{ mode: "single", selectedId, onChange: setSelectedId }}
				empty={
					<Box textAlign="center" color="text-status-inactive">
						No {noun}s.
					</Box>
				}
			/>
			{canEdit && renderCreate(modalProps("create"))}
			{canEdit && selected && renderEdit(selected, modalProps("edit"))}
			{canDelete && selected && (
				<DialogAction
					{...modalProps("delete")}
					title={`Delete ${describe(selected)}?`}
					description={
						needsRedeploy
							? "It stays in effect until the next deployment."
							: "This takes effect straight away."
					}
					confirmLabel="Delete"
					onClick={async () => {
						try {
							await onDelete(selected);
							setSelectedId(null);
							notify("success", { header: `${describe(selected)} deleted` });
						} catch (error) {
							notify("error", {
								header: `Couldn't delete ${describe(selected)}`,
								content: errorMessage(error),
							});
						}
					}}
				/>
			)}
		</>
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
			renderCreate={(props) => (
				<HandlePorts applicationId={applicationId} {...props} />
			)}
			renderEdit={(p, props) => (
				<HandlePorts
					applicationId={applicationId}
					portId={p.portId}
					{...props}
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
			renderCreate={(props) => (
				<HandleRedirect applicationId={applicationId} {...props} />
			)}
			renderEdit={(r, props) => (
				<HandleRedirect
					applicationId={applicationId}
					redirectId={r.redirectId}
					{...props}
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
					cell: () => <Box color="text-status-inactive">••••••••</Box>,
				},
			]}
			canEdit={canEdit}
			canDelete={canEdit}
			renderCreate={(props) => (
				<HandleSecurity applicationId={applicationId} {...props} />
			)}
			renderEdit={(s, props) => (
				<HandleSecurity
					applicationId={applicationId}
					securityId={s.securityId}
					{...props}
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
			renderCreate={(props) => (
				<AddVolumes
					serviceId={applicationId}
					serviceType="application"
					refetch={refresh}
					{...props}
				/>
			)}
			renderEdit={(m, props) => (
				<UpdateVolume
					mountId={m.mountId}
					type={m.type}
					serviceType="application"
					refetch={refresh}
					{...props}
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
		<SpaceBetween size="l">
			<SegmentedControl
				label="Advanced settings"
				selectedId={section}
				onChange={({ detail }) =>
					navigate({
						search: (prev) => ({ ...prev, section: detail.selectedId }),
						replace: true,
					})
				}
				options={SECTIONS.map((s) => ({ id: s.id, text: s.label }))}
			/>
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
			{section === "build" && <ShowBuildServer applicationId={applicationId} />}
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
		</SpaceBetween>
	);
};
