import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SideNavigation from "@cloudscape-design/components/side-navigation";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { type ReactNode, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import {
	EndpointSpecForm,
	HealthCheckForm,
	LabelsForm,
	LogDriverForm,
	ModeForm,
	NetworkForm,
	PlacementForm,
	RestartPolicyForm,
	RollbackConfigForm,
	StopGracePeriodForm,
	UpdateConfigForm,
} from "./swarm-forms";

type MenuItem = {
	id: string;
	label: string;
	description: string;
	docDescription: string;
};

const menuItems: MenuItem[] = [
	{
		id: "health-check",
		label: "Health check",
		description: "Configure health check settings",
		docDescription:
			"Configure HEALTHCHECK to test a container's health. Determines if a container is healthy by running a command inside the container. Test, Interval, Timeout, StartPeriod, and Retries control health monitoring.",
	},
	{
		id: "restart-policy",
		label: "Restart policy",
		description: "Configure restart policy",
		docDescription:
			"Configure the restart policy for containers in the service. Condition (none, on-failure, any), Delay (nanoseconds between restarts), MaxAttempts, and Window control restart behavior.",
	},
	{
		id: "placement",
		label: "Placement",
		description: "Configure placement constraints",
		docDescription:
			"Control which nodes service tasks can be scheduled on. Constraints (node.id==xyz), Preferences (spread.node.labels.zone), MaxReplicas, and Platforms specify task placement rules.",
	},
	{
		id: "update-config",
		label: "Update config",
		description: "Configure update strategy",
		docDescription:
			"Configure how the service should be updated. Parallelism (tasks updated simultaneously), Delay, FailureAction (pause, continue, rollback), Monitor, MaxFailureRatio, and Order (stop-first, start-first) control updates.",
	},
	{
		id: "rollback-config",
		label: "Rollback config",
		description: "Configure rollback strategy",
		docDescription:
			"Configure automated rollback on update failure. Uses same parameters as UpdateConfig: Parallelism, Delay, FailureAction, Monitor, MaxFailureRatio, and Order.",
	},
	{
		id: "mode",
		label: "Mode",
		description: "Configure service mode",
		docDescription:
			"Set service mode to either 'Replicated' with a specified number of tasks (Replicas), or 'Global' (one task per node).",
	},
	{
		id: "network",
		label: "Network",
		description: "Configure network attachments",
		docDescription:
			"Attach the service to one or more networks. Specify the network name (Target) and optional network aliases for service discovery.",
	},
	{
		id: "labels",
		label: "Labels",
		description: "Configure service labels",
		docDescription:
			"Add metadata to services using labels. Labels are key-value pairs (e.g., com.example.foo=bar) for organizing and filtering services.",
	},
	{
		id: "stop-grace-period",
		label: "Stop grace period",
		description: "Configure stop grace period",
		docDescription:
			"Time to wait before forcefully killing a container. Specified in nanoseconds (e.g., 10000000000 = 10 seconds). Allows containers to shutdown gracefully.",
	},
	{
		id: "endpoint-spec",
		label: "Endpoint spec",
		description: "Configure endpoint specification",
		docDescription:
			"Configure endpoint mode for service discovery. Mode 'vip' (virtual IP - default) uses a single virtual IP. Mode 'dnsrr' (DNS round-robin) returns DNS entries for all tasks.",
	},
	{
		id: "log-driver",
		label: "Log driver",
		description: "Configure logging driver",
		docDescription:
			"Set the logging driver and its options for the service containers. Use json-file with max-size and max-file to rotate logs and keep them from filling the disk.",
	},
];

interface Props {
	id: string;
	type:
		| "application"
		| "libsql"
		| "mariadb"
		| "mongo"
		| "mysql"
		| "postgres"
		| "redis";
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const AddSwarmSettings = ({
	id,
	type,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [activeMenu, setActiveMenu] = useState<string>("health-check");
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const active = menuItems.find((item) => item.id === activeMenu);
	return (
		<>
			<Trigger onOpen={() => setVisible(true)}>
				{children ?? <Button iconName="settings">Swarm settings</Button>}
			</Trigger>
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="max"
				header={
					<Header description="Configure swarm settings for your service.">
						Swarm settings
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						cancelLabel="Close"
					/>
				}
			>
				<SpaceBetween size="l">
					<Alert type="info">
						Changing settings such as placements may make logs, monitoring,
						backups and other features unavailable.
					</Alert>
					<div className="flex flex-col gap-6 md:flex-row">
						<div className="shrink-0 md:w-56">
							<SideNavigation
								activeHref={`#${activeMenu}`}
								onFollow={(event) => {
									event.preventDefault();
									setActiveMenu(event.detail.href.slice(1));
								}}
								items={menuItems.map((item) => ({
									type: "link" as const,
									text: item.label,
									href: `#${item.id}`,
								}))}
							/>
						</div>
						<div className="min-w-0 flex-1">
							<SpaceBetween size="l">
								{active && (
									<Header variant="h3" description={active.docDescription}>
										{active.label}
									</Header>
								)}
								<Box>
									{activeMenu === "health-check" && (
										<HealthCheckForm id={id} type={type} />
									)}
									{activeMenu === "restart-policy" && (
										<RestartPolicyForm id={id} type={type} />
									)}
									{activeMenu === "placement" && (
										<PlacementForm id={id} type={type} />
									)}
									{activeMenu === "update-config" && (
										<UpdateConfigForm id={id} type={type} />
									)}
									{activeMenu === "rollback-config" && (
										<RollbackConfigForm id={id} type={type} />
									)}
									{activeMenu === "mode" && <ModeForm id={id} type={type} />}
									{activeMenu === "network" && (
										<NetworkForm id={id} type={type} />
									)}
									{activeMenu === "labels" && (
										<LabelsForm id={id} type={type} />
									)}
									{activeMenu === "stop-grace-period" && (
										<StopGracePeriodForm id={id} type={type} />
									)}
									{activeMenu === "endpoint-spec" && (
										<EndpointSpecForm id={id} type={type} />
									)}
									{activeMenu === "log-driver" && (
										<LogDriverForm id={id} type={type} />
									)}
								</Box>
							</SpaceBetween>
						</div>
					</div>
				</SpaceBetween>
			</Modal>
		</>
	);
};
