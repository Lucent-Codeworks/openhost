import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

interface GPUSupportProps {
	serverId?: string;
}

export function GPUSupport({ serverId }: GPUSupportProps) {
	const [isLoading, setIsLoading] = useState(false);
	const [isRefreshing, setIsRefreshing] = useState(false);
	const utils = api.useContext();

	const {
		data: gpuStatus,
		isLoading: isChecking,
		refetch,
	} = api.settings.checkGPUStatus.useQuery(
		{ serverId },
		{
			enabled: serverId !== undefined,
		},
	);

	const setupGPU = api.settings.setupGPU.useMutation({
		onMutate: () => {
			setIsLoading(true);
		},
		onSuccess: async () => {
			notify("success", { header: "Enabled GPU support" });
			setIsLoading(false);
			await utils.settings.checkGPUStatus.invalidate({ serverId });
		},
		onError: (error) => {
			notify("error", {
				header: "Couldn't enable GPU support",
				content: error.message || "Check the server logs.",
			});
			setIsLoading(false);
		},
	});

	const handleRefresh = async () => {
		setIsRefreshing(true);
		try {
			await utils.settings.checkGPUStatus.invalidate({ serverId });
			await refetch();
		} catch {
			notify("error", { header: "Couldn't refresh the GPU status" });
		} finally {
			setIsRefreshing(false);
		}
	};
	useEffect(() => {
		handleRefresh();
	}, []);

	const handleEnableGPU = async () => {
		if (serverId === undefined) {
			notify("error", { header: "No server selected" });
			return;
		}

		try {
			await setupGPU.mutateAsync({ serverId });
		} catch {
			// The mutation's onError reports it.
		}
	};

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Configure and monitor GPU support for Docker Swarm."
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<Button
								iconName="refresh"
								ariaLabel="Refresh GPU status"
								onClick={() => void handleRefresh()}
								loading={isRefreshing}
								disabled={isChecking}
							/>
							<DialogAction
								title="Enable GPU support"
								description="This enables GPU support for Docker Swarm on this server. Make sure the required hardware and drivers are installed."
								confirmLabel="Enable"
								onClick={handleEnableGPU}
							>
								<Button
									variant="primary"
									loading={isLoading}
									disabled={isLoading || serverId === undefined || isChecking}
								>
									{gpuStatus?.swarmEnabled ? "Reconfigure GPU" : "Enable GPU"}
								</Button>
							</DialogAction>
						</SpaceBetween>
					}
				>
					GPU configuration
				</Header>
			}
		>
			<SpaceBetween size="l">
				<Alert type="info" header="System requirements">
					<ul className="list-inside list-disc">
						<li>NVIDIA GPU hardware must be physically installed</li>
						<li>
							NVIDIA drivers must be installed and running (check with
							nvidia-smi)
						</li>
						<li>
							NVIDIA Container Runtime must be installed
							(nvidia-container-runtime)
						</li>
						<li>The user must have sudo or administrative privileges</li>
						<li>The system must support CUDA for GPU acceleration</li>
					</ul>
				</Alert>

				{isChecking ? (
					<StatusIndicator type="loading">Checking GPU status</StatusIndicator>
				) : (
					<ColumnLayout columns={2} variant="text-grid">
						<SpaceBetween size="s">
							<Box variant="h3">Prerequisites</Box>
							<KeyValuePairs
								columns={1}
								items={[
									statusItem({
										label: "NVIDIA driver",
										isEnabled: gpuStatus?.driverInstalled,
										description: gpuStatus?.driverVersion
											? `Installed (v${gpuStatus.driverVersion})`
											: "Not installed",
									}),
									{
										label: "GPU model",
										value: gpuStatus?.gpuModel || "Not detected",
									},
									{
										label: "GPU memory",
										value: gpuStatus?.memoryInfo || "Not available",
									},
									{
										label: "Available GPUs",
										value: gpuStatus?.availableGPUs || 0,
									},
									statusItem({
										label: "CUDA support",
										isEnabled: gpuStatus?.cudaSupport,
										description: gpuStatus?.cudaVersion
											? `Available (v${gpuStatus.cudaVersion})`
											: "Not available",
									}),
									statusItem({
										label: "NVIDIA Container Runtime",
										isEnabled: gpuStatus?.runtimeInstalled,
										description: gpuStatus?.runtimeInstalled
											? "Installed"
											: "Not installed",
									}),
								]}
							/>
						</SpaceBetween>
						<SpaceBetween size="s">
							<Box variant="h3">Docker Swarm GPU status</Box>
							<KeyValuePairs
								columns={1}
								items={[
									statusItem({
										label: "Runtime configuration",
										isEnabled: gpuStatus?.runtimeConfigured,
										description: gpuStatus?.runtimeConfigured
											? "Default runtime"
											: "Not the default runtime",
									}),
									statusItem({
										label: "Swarm GPU support",
										isEnabled: gpuStatus?.swarmEnabled,
										description: gpuStatus?.swarmEnabled
											? `Enabled (${gpuStatus.gpuResources} GPU${gpuStatus.gpuResources !== 1 ? "s" : ""})`
											: "Not enabled",
									}),
								]}
							/>
						</SpaceBetween>
					</ColumnLayout>
				)}
			</SpaceBetween>
		</Container>
	);
}

interface StatusRowProps {
	label: string;
	isEnabled?: boolean;
	description?: string;
	value?: string | number;
	showIcon?: boolean;
}

const statusValue = ({
	isEnabled,
	description,
	value,
	showIcon = true,
}: StatusRowProps) =>
	showIcon ? (
		<StatusIndicator type={isEnabled ? "success" : "error"}>
			{description || (isEnabled ? "Installed" : "Not installed")}
		</StatusIndicator>
	) : (
		value
	);

/** A check as a KeyValuePairs item: the label and a success/error state. */
export const statusItem = (props: StatusRowProps) => ({
	label: props.label,
	value: statusValue(props),
});

export function StatusRow(props: StatusRowProps) {
	return (
		<div className="flex items-center justify-between gap-4">
			<Box variant="span">{props.label}</Box>
			{props.showIcon === false ? (
				<Box variant="span" color="text-body-secondary">
					{props.value}
				</Box>
			) : (
				statusValue(props)
			)}
		</div>
	);
}
