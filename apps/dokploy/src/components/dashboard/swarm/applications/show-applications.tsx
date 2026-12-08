import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import Table from "@cloudscape-design/components/table";
import { lazy, Suspense, useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";

const DockerLogsId = lazy(() =>
	import("~/components/dashboard/docker/logs/docker-logs-id").then((e) => ({
		default: e.DockerLogsId,
	})),
);

interface ApplicationRow {
	key: string;
	ID: string;
	Image: string;
	Mode: string;
	Name: string;
	Ports: string;
	Replicas: string;
	CurrentState: string;
	DesiredState: string;
	Error: string;
	Node: string;
}

interface Props {
	serverId?: string;
}

export const ShowNodeApplications = ({ serverId }: Props) => {
	const [visible, setVisible] = useState(false);
	const [selected, setSelected] = useState<ApplicationRow[]>([]);
	const [showLogs, setShowLogs] = useState(false);
	const { data: nodeApps, isPending: appsLoading } =
		api.swarm.getNodeApps.useQuery({ serverId }, { enabled: visible });
	const appNames = nodeApps?.map((app) => app.Name) ?? [];
	const { data: appDetails, isPending: detailsLoading } =
		api.swarm.getAppInfos.useQuery(
			{ appName: appNames, serverId },
			{ enabled: visible && !!nodeApps },
		);

	const rows: ApplicationRow[] = (nodeApps ?? []).flatMap((app) => {
		const details =
			appDetails?.filter((d) => d.Name.startsWith(`${app.Name}.`)) ?? [];
		if (details.length === 0)
			return [
				{
					...app,
					key: app.ID,
					CurrentState: "N/A",
					DesiredState: "N/A",
					Error: "",
					Node: "N/A",
				},
			];
		return details.map((d, i) => ({
			...app,
			key: `${app.ID}-${i}`,
			CurrentState: d.CurrentState,
			DesiredState: d.DesiredState,
			Error: d.Error,
			Node: d.Node,
			Ports: d.Ports || app.Ports,
		}));
	});
	const current = selected[0];

	const close = () => {
		setVisible(false);
		setSelected([]);
		setShowLogs(false);
	};

	return (
		<>
			<Button onClick={() => setVisible(true)}>Services</Button>
			<Modal
				visible={visible}
				onDismiss={close}
				size="max"
				header={
					<Header description="Services running on this node.">
						Node services
					</Header>
				}
				footer={<ModalFooter onCancel={close} cancelLabel="Close" />}
			>
				<SpaceBetween size="l">
					<Table
						variant="embedded"
						selectionType="single"
						selectedItems={selected}
						onSelectionChange={({ detail }) => {
							setSelected(detail.selectedItems);
							setShowLogs(false);
						}}
						loading={appsLoading || (!!nodeApps && detailsLoading)}
						loadingText="Loading services"
						items={rows}
						trackBy="key"
						wrapLines
						header={
							<Header
								variant="h3"
								counter={`(${rows.length})`}
								actions={
									<Button disabled={!current} onClick={() => setShowLogs(true)}>
										View logs
									</Button>
								}
							>
								Services
							</Header>
						}
						empty={
							<Box textAlign="center" color="inherit">
								No services on this node.
							</Box>
						}
						columnDefinitions={[
							{
								id: "name",
								header: "Name",
								isRowHeader: true,
								cell: (r) => r.Name,
							},
							{ id: "image", header: "Image", cell: (r) => r.Image },
							{ id: "mode", header: "Mode", cell: (r) => r.Mode },
							{
								id: "current",
								header: "Current state",
								cell: (r) => r.CurrentState,
							},
							{
								id: "desired",
								header: "Desired state",
								cell: (r) => r.DesiredState,
							},
							{ id: "replicas", header: "Replicas", cell: (r) => r.Replicas },
							{ id: "ports", header: "Ports", cell: (r) => r.Ports || "-" },
							{ id: "error", header: "Error", cell: (r) => r.Error || "-" },
						]}
					/>
					{showLogs && current && (
						<Suspense fallback={<Spinner />}>
							<DockerLogsId
								containerId={current.ID}
								serverId={serverId}
								runType="swarm"
							/>
						</Suspense>
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};
