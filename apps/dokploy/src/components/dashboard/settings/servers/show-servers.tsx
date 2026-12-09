import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import ButtonDropdown, {
	type ButtonDropdownProps,
} from "@cloudscape-design/components/button-dropdown";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import Pagination from "@cloudscape-design/components/pagination";
import Popover from "@cloudscape-design/components/popover";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { format } from "date-fns";
import { useState } from "react";
import { api, type RouterOutputs } from "~/utils/api";
import { TerminalModal } from "../web-server/terminal-modal";
import { ShowServerActions } from "./actions/show-server-actions";
import { ToggleRemoteServersOnly } from "./actions/toggle-remote-servers-only";
import { DeleteServerModal } from "./delete-server-modal";
import { HandleServers } from "./handle-servers";
import { ShowServerSecurity } from "./security/show-server-security";
import { SetupServer } from "./setup-server";
import { ShowMonitoringModal } from "./show-monitoring-modal";
import { WelcomeSubscription } from "./welcome-stripe/welcome-subscription";

type Server = RouterOutputs["server"]["all"][number];
type Dialog =
	| "setup"
	| "terminal"
	| "security"
	| "edit"
	| "actions"
	| "monitoring"
	| "delete";

const Empty = ({ children }: { children: string }) => (
	<Box textAlign="center" color="inherit" padding="s">
		{children}
	</Box>
);

export const ShowServers = () => {
	const navigate = useNavigate();
	const { success, terminal } = useSearch({ strict: false });
	const { data, isPending } = api.server.all.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: auth } = api.user.get.useQuery();

	const servers = data ?? [];
	const [selectedId, setSelectedId] = useState<string | null>(terminal ?? null);
	const [dialog, setDialog] = useState<Dialog | null>(
		terminal ? "terminal" : null,
	);
	const selected = servers.find((s) => s.serverId === selectedId) ?? null;

	const { items, collectionProps, filterProps, paginationProps } =
		useCollection(servers, {
			filtering: {
				filteringFunction: (s, text) => {
					const term = text.trim().toLowerCase();
					return (
						s.name.toLowerCase().includes(term) || s.ipAddress.includes(term)
					);
				},
				empty: <Empty>No servers yet. Add one to deploy remotely.</Empty>,
				noMatch: <Empty>No matches</Empty>,
			},
			pagination: { pageSize: 20 },
			sorting: { defaultState: { sortingColumn: { sortingField: "name" } } },
		});

	const controlled = (kind: Dialog) => ({
		open: dialog === kind,
		onOpenChange: (open: boolean) => setDialog(open ? kind : null),
	});

	const active = selected?.serverStatus === "active";
	const hasKey = !!selected?.sshKeyId;
	const isBuild = selected?.serverType === "build";
	const actionItems: ButtonDropdownProps.Items = [
		{ id: "setup", text: "Set up server", disabled: !active },
		{ id: "edit", text: "Edit" },
		{
			id: "terminal",
			text: "Terminal",
			disabled: !active || !hasKey || !permissions?.server.terminal,
		},
		{
			id: "security",
			text: "Security",
			disabled: !active || !hasKey || !permissions?.server.read,
		},
		{
			id: "actions",
			text: "Web server actions",
			disabled: !active || !hasKey || isBuild,
		},
		...(isCloud
			? [
					{
						id: "monitoring",
						text: "Monitoring",
						disabled: !active || !hasKey || isBuild,
					},
				]
			: []),
		{
			id: "delete",
			text: "Delete",
			disabled: !permissions?.server.delete,
		},
	];

	const canManageSettings =
		!isCloud && (auth?.role === "owner" || auth?.role === "admin");

	return (
		<SpaceBetween size="l">
			{success && isCloud && <WelcomeSubscription />}
			{canManageSettings && (
				<Container header={<Header variant="h2">Server policy</Header>}>
					<ToggleRemoteServersOnly />
				</Container>
			)}
			<Table
				{...collectionProps}
				variant="full-page"
				loading={isPending}
				loadingText="Loading servers"
				items={items}
				trackBy="serverId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.serverId ?? null)
				}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={`(${servers.length})`}
						description="Servers your applications, databases and builds run on."
						info={
							isCloud && (
								<Link
									variant="info"
									onFollow={() =>
										navigate({
											to: "/dashboard/settings/servers",
											search: { success: true },
										})
									}
								>
									Restart onboarding
								</Link>
							)
						}
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<ButtonDropdown
									disabled={!selected}
									items={actionItems}
									onItemClick={({ detail }) => setDialog(detail.id as Dialog)}
								>
									Actions
								</ButtonDropdown>
								{permissions?.server.create && <HandleServers />}
							</SpaceBetween>
						}
					>
						Servers
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find servers by name or IP"
					/>
				}
				pagination={<Pagination {...paginationProps} />}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						cell: (s) => s.name,
						sortingField: "name",
						isRowHeader: true,
					},
					...(isCloud
						? [
								{
									id: "status",
									header: "Status",
									cell: (s: Server) =>
										s.serverStatus === "active" ? (
											<StatusIndicator type="success">Active</StatusIndicator>
										) : (
											<Popover
												size="medium"
												header="Server deactivated"
												content="This server is deactivated because of an unpaid invoice. Pay it to reactivate the server, or contact support if you think this is a mistake."
											>
												<StatusIndicator type="error">
													{s.serverStatus}
												</StatusIndicator>
											</Popover>
										),
								},
							]
						: []),
					{
						id: "type",
						header: "Type",
						cell: (s) => (s.serverType === "build" ? "Build" : "Deploy"),
						sortingField: "serverType",
					},
					{
						id: "address",
						header: "Address",
						cell: (s) => (
							<Box variant="code">
								{s.ipAddress}:{s.port}
							</Box>
						),
					},
					{ id: "user", header: "User", cell: (s) => s.username },
					{
						id: "key",
						header: "SSH key",
						cell: (s) =>
							s.sshKeyId ? (
								<StatusIndicator type="success">Attached</StatusIndicator>
							) : (
								<StatusIndicator type="stopped">None</StatusIndicator>
							),
					},
					{
						id: "created",
						header: "Created",
						cell: (s) => format(new Date(s.createdAt), "PPp"),
						sortingField: "createdAt",
					},
				]}
			/>

			{selected && (
				<>
					<SetupServer serverId={selected.serverId} {...controlled("setup")} />
					<HandleServers serverId={selected.serverId} {...controlled("edit")} />
					<TerminalModal
						serverId={selected.serverId}
						{...controlled("terminal")}
					/>
					<ShowServerSecurity
						serverId={selected.serverId}
						{...controlled("security")}
					/>
					<ShowServerActions
						serverId={selected.serverId}
						{...controlled("actions")}
					/>
					{isCloud && (
						<ShowMonitoringModal
							url={`http://${selected.ipAddress}:${selected.metricsConfig?.server?.port}/metrics`}
							token={selected.metricsConfig?.server?.token}
							{...controlled("monitoring")}
						/>
					)}
					<DeleteServerModal
						serverId={selected.serverId}
						serverName={selected.name}
						{...controlled("delete")}
					/>
				</>
			)}
		</SpaceBetween>
	);
};
