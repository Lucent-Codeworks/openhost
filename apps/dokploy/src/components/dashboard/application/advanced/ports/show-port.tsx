import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { HandlePorts } from "./handle-ports";

interface Props {
	applicationId: string;
}

export const ShowPorts = ({ applicationId }: Props) => {
	const { data, refetch, isPending } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const { mutateAsync: deletePort } = api.port.delete.useMutation();
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);

	const items = data?.ports ?? [];
	const selected = items.find((p) => p.portId === selectedId);

	return (
		<SpaceBetween size="m">
			{items.length > 0 && (
				<Alert type="info">
					Redeploy after adding, editing or deleting ports to apply the changes.
				</Alert>
			)}
			<Table
				variant="container"
				loading={isPending}
				loadingText="Loading ports"
				items={items}
				trackBy="portId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.portId ?? null)
				}
				header={
					<Header
						counter={items.length ? `(${items.length})` : undefined}
						description="Publish container ports directly on the server, bypassing Traefik."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									disabled={!selected}
									onClick={() => setDialog("delete")}
								>
									Delete
								</Button>
								<Button disabled={!selected} onClick={() => setDialog("edit")}>
									Edit
								</Button>
								<HandlePorts applicationId={applicationId} />
							</SpaceBetween>
						}
					>
						Ports
					</Header>
				}
				columnDefinitions={[
					{
						id: "published",
						header: "Published port",
						isRowHeader: true,
						cell: (p) => p.publishedPort,
					},
					{ id: "target", header: "Target port", cell: (p) => p.targetPort },
					{
						id: "protocol",
						header: "Protocol",
						cell: (p) => p.protocol.toUpperCase(),
					},
					{
						id: "mode",
						header: "Publish mode",
						cell: (p) => (p.publishMode === "host" ? "Host" : "Ingress"),
					},
				]}
				empty={
					<Box textAlign="center" color="inherit" padding="l">
						<b>No ports</b>
						<Box variant="p" color="inherit">
							This application is only reachable through its domains.
						</Box>
					</Box>
				}
			/>
			{selected && (
				<>
					<HandlePorts
						applicationId={applicationId}
						portId={selected.portId}
						open={dialog === "edit"}
						onOpenChange={(o) => setDialog(o ? "edit" : null)}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(o) => setDialog(o ? "delete" : null)}
						title="Delete port"
						confirmLabel="Delete"
						description={`Stop publishing port ${selected.publishedPort}? Redeploy to apply the change.`}
						onClick={async () => {
							await deletePort({ portId: selected.portId })
								.then(() => {
									refetch();
									setSelectedId(null);
									notify("success", { header: "Port deleted" });
								})
								.catch(() =>
									notify("error", { header: "Error deleting port" }),
								);
						}}
					/>
				</>
			)}
		</SpaceBetween>
	);
};
