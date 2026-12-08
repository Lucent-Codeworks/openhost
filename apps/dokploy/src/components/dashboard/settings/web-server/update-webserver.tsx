import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";

type ServiceStatus = {
	status: "healthy" | "unhealthy";
	message?: string;
};

type HealthResult = {
	postgres: ServiceStatus;
	traefik: ServiceStatus;
};

type ModalState = "idle" | "checking" | "results" | "updating";

const ServiceStatusItem = ({
	name,
	service,
}: {
	name: string;
	service: ServiceStatus;
}) => (
	<StatusIndicator type={service.status === "healthy" ? "success" : "error"}>
		{name}
		{service.status === "unhealthy" && service.message
			? ` — ${service.message}`
			: ""}
	</StatusIndicator>
);

const TITLES: Record<ModalState, string> = {
	idle: "Update the server?",
	checking: "Verifying services",
	results: "Ready to update",
	updating: "Updating the server",
};

interface Props {
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const UpdateWebServer = ({ open: openProp, onOpenChange }: Props) => {
	const [modalState, setModalState] = useState<ModalState>("idle");
	const [ownOpen, setOwnOpen] = useState(false);
	const open = openProp ?? ownOpen;
	const setOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [healthResult, setHealthResult] = useState<HealthResult | null>(null);

	const { mutateAsync: updateServer } = api.settings.updateServer.useMutation();
	const { refetch: checkHealth } =
		api.settings.checkInfrastructureHealth.useQuery(undefined, {
			enabled: false,
		});

	const handleVerify = async () => {
		setModalState("checking");
		setHealthResult(null);

		try {
			const result = await checkHealth();
			if (result.data) {
				setHealthResult(result.data);
			}
		} catch {
			// checkHealth failed entirely
		}
		setModalState("results");
	};

	const allHealthy =
		healthResult &&
		healthResult.postgres.status === "healthy" &&
		healthResult.traefik.status === "healthy";

	const checkIsUpdateFinished = async () => {
		try {
			const response = await fetch("/api/health");
			if (!response.ok) {
				throw new Error("Health check failed");
			}

			notify("success", {
				header: "Server updated",
				content: "Reloading the page to load the new version...",
			});

			setTimeout(() => {
				window.location.reload();
			}, 2000);
		} catch {
			await new Promise((resolve) => setTimeout(resolve, 2000));
			void checkIsUpdateFinished();
		}
	};

	const handleConfirm = async () => {
		try {
			setModalState("updating");
			await updateServer();

			await new Promise((resolve) => setTimeout(resolve, 8000));

			await checkIsUpdateFinished();
		} catch (error) {
			setModalState("results");
			notify("error", {
				header: "Couldn't update the server",
				content:
					error instanceof Error && error.message
						? error.message
						: "Please try again.",
			});
		}
	};

	const handleClose = () => {
		if (modalState !== "updating") {
			setOpen(false);
			setModalState("idle");
			setHealthResult(null);
		}
	};

	const showActions = modalState === "idle" || modalState === "results";

	return (
		<>
			{openProp === undefined && (
				<Button
					variant="primary"
					iconName="download"
					onClick={() => setOpen(true)}
				>
					Update server
				</Button>
			)}
			<Modal
				visible={open}
				onDismiss={handleClose}
				header={
					modalState === "results" && healthResult && !allHealthy
						? "Service issues detected"
						: TITLES[modalState]
				}
				footer={
					showActions && (
						<ModalFooter
							onCancel={handleClose}
							primaryLabel={
								modalState === "results" && !allHealthy
									? "Update anyway"
									: "Update"
							}
							onPrimary={handleConfirm}
							extra={
								<Button iconName="refresh" onClick={handleVerify}>
									{modalState === "idle" ? "Verify status" : "Check again"}
								</Button>
							}
						/>
					)
				}
			>
				<SpaceBetween size="m">
					{modalState === "idle" && (
						<>
							<Box>
								This updates the web server to the new version. The panel is
								unavailable during the update and reloads when it finishes.
							</Box>
							<Box color="text-body-secondary">
								Verify that PostgreSQL and Traefik are healthy before updating.
							</Box>
						</>
					)}
					{modalState === "checking" && (
						<StatusIndicator type="loading">
							Checking PostgreSQL and Traefik...
						</StatusIndicator>
					)}
					{modalState === "results" && healthResult && (
						<>
							<SpaceBetween size="xs">
								<ServiceStatusItem
									name="PostgreSQL"
									service={healthResult.postgres}
								/>
								<ServiceStatusItem
									name="Traefik"
									service={healthResult.traefik}
								/>
							</SpaceBetween>
							{allHealthy ? (
								<Box color="text-body-secondary">
									All services are running. You can update.
								</Box>
							) : (
								<AlertBlock type="warning">
									Some services are unhealthy. You can still update.
								</AlertBlock>
							)}
						</>
					)}
					{modalState === "results" && !healthResult && (
						<AlertBlock type="warning">
							Couldn't verify services. You can still update.
						</AlertBlock>
					)}
					{modalState === "updating" && (
						<StatusIndicator type="loading">
							Updating the server, please wait...
						</StatusIndicator>
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};
