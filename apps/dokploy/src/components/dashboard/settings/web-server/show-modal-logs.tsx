import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import type React from "react";
import { lazy, Suspense, useEffect, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

export const DockerLogsId = lazy(() =>
	import("~/components/dashboard/docker/logs/docker-logs-id").then((e) => ({
		default: e.DockerLogsId,
	})),
);

type Container = { containerId: string; name: string; state: string };

/** Picks one of an app's containers; shared by the logs and terminal modals. */
export const ContainerSelect = ({
	containers,
	loading,
	value,
	onChange,
	label = "Container",
}: {
	containers?: Container[];
	loading: boolean;
	value?: string;
	onChange: (containerId: string) => void;
	label?: string;
}) => {
	const options = (containers ?? []).map((container) => ({
		value: container.containerId,
		label: container.name,
		description: container.containerId,
		labelTag: container.state,
	}));
	return (
		<FormField label={label}>
			<Select
				selectedOption={options.find((o) => o.value === value) ?? null}
				onChange={({ detail }) =>
					detail.selectedOption.value && onChange(detail.selectedOption.value)
				}
				options={options}
				placeholder="Choose a container"
				statusType={loading ? "loading" : "finished"}
				loadingText="Loading containers"
				empty="No containers found"
				filteringType="auto"
			/>
		</FormField>
	);
};

interface Props {
	appName: string;
	children?: React.ReactNode;
	serverId?: string;
	type?: "standalone" | "swarm";
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const ShowModalLogs = ({
	appName,
	children,
	serverId,
	type = "swarm",
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const { data, isPending } = api.docker.getContainersByAppLabel.useQuery(
		{
			appName,
			serverId,
			type,
		},
		{
			enabled: !!appName,
		},
	);
	const [containerId, setContainerId] = useState<string | undefined>();

	useEffect(() => {
		if (data && data?.length > 0) {
			setContainerId(data[0]?.containerId);
		}
	}, [data]);

	const trigger =
		children ?? (open === undefined ? <Button>View logs</Button> : null);

	return (
		<>
			{trigger && <Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="max"
				header={`Logs for ${appName}`}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						cancelLabel="Close"
					/>
				}
			>
				{visible && (
					<SpaceBetween size="l">
						<ContainerSelect
							containers={data}
							loading={isPending}
							value={containerId}
							onChange={setContainerId}
						/>
						<Suspense fallback={<Spinner />}>
							<DockerLogsId
								containerId={containerId || ""}
								serverId={serverId}
								runType="native"
							/>
						</Suspense>
					</SpaceBetween>
				)}
			</Modal>
		</>
	);
};
