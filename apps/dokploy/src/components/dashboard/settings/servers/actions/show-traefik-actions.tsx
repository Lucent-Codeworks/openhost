import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { useHealthCheckAfterMutation } from "~/hooks/use-health-check-after-mutation";
import { api } from "~/utils/api";
import { EditTraefikEnv } from "../../web-server/edit-traefik-env";
import { ManageTraefikPorts } from "../../web-server/manage-traefik-ports";
import { ShowModalLogs } from "../../web-server/show-modal-logs";
import { UpdateTraefikVersion } from "../../web-server/update-traefik-version";
import { FixCertificateConflicts } from "./fix-certificate-conflicts";

interface Props {
	serverId?: string;
}

type Dialog = "logs" | "env" | "dashboard" | "ports" | "conflicts" | "version";

export const ShowTraefikActions = ({ serverId }: Props) => {
	const [dialog, setDialog] = useState<Dialog | null>(null);
	const controlled = (kind: Dialog) => ({
		open: dialog === kind,
		onOpenChange: (open: boolean) => setDialog(open ? kind : null),
	});

	const { mutateAsync: reloadTraefik, isPending: reloadTraefikIsLoading } =
		api.settings.reloadTraefik.useMutation();

	const { mutateAsync: toggleDashboard, isPending: toggleDashboardIsLoading } =
		api.settings.toggleDashboard.useMutation();

	const { data: haveTraefikDashboardPortEnabled, refetch: refetchDashboard } =
		api.settings.haveTraefikDashboardPortEnabled.useQuery({
			serverId,
		});
	const { data: conflictHosts } = api.settings.certificateConflicts.useQuery({
		serverId,
	});

	const {
		execute: executeWithHealthCheck,
		isExecuting: isHealthCheckExecuting,
	} = useHealthCheckAfterMutation({
		initialDelay: 5000,
		pollInterval: 4000,
		successMessage: "Traefik dashboard updated successfully",
		onSuccess: () => {
			refetchDashboard();
		},
	});

	const {
		execute: executeReloadWithHealthCheck,
		isExecuting: isReloadHealthCheckExecuting,
	} = useHealthCheckAfterMutation({
		initialDelay: 5000,
		pollInterval: 4000,
		successMessage: "Traefik Reloaded",
	});

	const busy =
		reloadTraefikIsLoading ||
		toggleDashboardIsLoading ||
		isHealthCheckExecuting ||
		isReloadHealthCheckExecuting;

	const reload = async () => {
		try {
			await executeReloadWithHealthCheck(() => reloadTraefik({ serverId }));
		} catch (error) {
			notify("error", {
				header: "Couldn't reload Traefik",
				content: (error as Error)?.message || "Try again.",
			});
		}
	};

	const onToggleDashboard = async () => {
		try {
			const run = executeWithHealthCheck(() =>
				toggleDashboard({
					enableDashboard: !haveTraefikDashboardPortEnabled,
					serverId: serverId,
				}),
			);
			setDialog(null);
			await run;
		} catch (error) {
			notify("error", {
				header: "Couldn't change the Traefik dashboard",
				content:
					(error as Error)?.message || "Check that port 8080 is available.",
			});
		}
	};

	const dashboardVerb = haveTraefikDashboardPortEnabled ? "Disable" : "Enable";

	return (
		<>
			<ButtonDropdown
				loading={busy}
				disabled={busy}
				items={[
					{
						id: "reload",
						text: "Reload",
						disabled: isReloadHealthCheckExecuting,
					},
					{ id: "logs", text: "View logs" },
					{ id: "env", text: "Modify environment" },
					{ id: "dashboard", text: `${dashboardVerb} dashboard` },
					{ id: "ports", text: "Additional port mappings" },
					...(conflictHosts?.length
						? [{ id: "conflicts", text: "Fix certificate conflicts" }]
						: []),
					{ id: "version", text: "Check version" },
				]}
				onItemClick={({ detail }) => {
					if (detail.id === "reload") void reload();
					else setDialog(detail.id as Dialog);
				}}
			>
				Traefik
			</ButtonDropdown>
			<ShowModalLogs
				appName="dokploy-traefik"
				serverId={serverId}
				type="standalone"
				{...controlled("logs")}
			/>
			<EditTraefikEnv serverId={serverId} {...controlled("env")} />
			<ManageTraefikPorts serverId={serverId} {...controlled("ports")} />
			<FixCertificateConflicts
				serverId={serverId}
				{...controlled("conflicts")}
			/>
			<UpdateTraefikVersion serverId={serverId} {...controlled("version")} />
			<Modal
				visible={dialog === "dashboard"}
				onDismiss={() => setDialog(null)}
				header={`${dashboardVerb} Traefik dashboard`}
				footer={
					<ModalFooter
						onCancel={() => setDialog(null)}
						primaryLabel={dashboardVerb}
						onPrimary={() => void onToggleDashboard()}
						loading={toggleDashboardIsLoading}
						disabled={isHealthCheckExecuting}
					/>
				}
			>
				<SpaceBetween size="m">
					<Alert type="warning">
						The Traefik container will be recreated from scratch. This means the
						container will be deleted and created again, which may cause
						downtime in your applications.
					</Alert>
					<Box variant="p">
						Are you sure you want to {dashboardVerb.toLowerCase()} the Traefik
						dashboard?
					</Box>
				</SpaceBetween>
			</Modal>
		</>
	);
};
