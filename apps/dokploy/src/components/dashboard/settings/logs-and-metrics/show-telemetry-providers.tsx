import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { telemetryProviderIcons } from "~/components/icons/telemetry-provider-icons";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { HandleTelemetryProvider } from "./handle-telemetry-provider";

export const ShowTelemetryProviders = () => {
	const utils = api.useUtils();
	const { data, isPending, refetch } = api.telemetryProvider.all.useQuery();
	const { data: availableTypes } =
		api.telemetryProvider.availableTypes.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { mutateAsync, isPending: isRemoving } =
		api.telemetryProvider.remove.useMutation();

	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
	const providers = data ?? [];
	const selected =
		providers.find((p) => p.telemetryProviderId === selectedId) ?? null;

	const typeLabel = (type: string) =>
		availableTypes?.find((t) => t.type === type)?.label ?? type;
	const supported = availableTypes?.length
		? ` (${availableTypes.map((t) => t.label).join(", ")})`
		: "";

	const handleDelete = async () => {
		if (!selected) return;
		try {
			const result = await mutateAsync({
				telemetryProviderId: selected.telemetryProviderId,
			});
			if (result.warning) {
				notify("warning", {
					header: "Provider deleted",
					content: result.warning,
				});
			} else {
				notify("success", {
					header: "Provider deleted",
					content: "The agents that used it were re-applied.",
				});
			}
			setSelectedId(null);
			refetch();
			utils.telemetryProvider.serverStatus.invalidate();
		} catch {
			notify("error", { header: "Couldn't delete the provider" });
		}
	};

	return (
		<>
			<Table
				variant="container"
				loading={isPending}
				loadingText="Loading providers"
				items={providers}
				trackBy="telemetryProviderId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.telemetryProviderId ?? null)
				}
				header={
					<Header
						counter={`(${providers.length})`}
						description={`Ship container logs and host and container metrics to an external provider${supported}. Then deploy the Vector agent on the servers below.`}
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								{permissions?.telemetryProvider.delete && (
									<Button
										disabled={!selected}
										loading={isRemoving}
										onClick={() => setDialog("delete")}
									>
										Delete
									</Button>
								)}
								{permissions?.telemetryProvider.create && (
									<>
										<Button
											disabled={!selected}
											onClick={() => setDialog("edit")}
										>
											Edit
										</Button>
										<HandleTelemetryProvider />
									</>
								)}
							</SpaceBetween>
						}
					>
						Providers
					</Header>
				}
				empty={
					<Box textAlign="center" color="inherit" padding="s">
						<SpaceBetween size="xs">
							<b>No providers</b>
							<Box color="inherit">
								Add a provider to start shipping logs and metrics.
							</Box>
						</SpaceBetween>
					</Box>
				}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						isRowHeader: true,
						cell: (p) => {
							const Icon =
								telemetryProviderIcons[
									p.providerType as keyof typeof telemetryProviderIcons
								];
							return (
								<span className="inline-flex items-center gap-2">
									{Icon && <Icon className="size-5 shrink-0" />}
									{p.name}
								</span>
							);
						},
					},
					{
						id: "type",
						header: "Type",
						cell: (p) => typeLabel(p.providerType),
					},
					{
						id: "signals",
						header: "Sends",
						cell: (p) => (
							<SpaceBetween direction="horizontal" size="xxs">
								{p.signals.includes("logs") && <Badge color="blue">Logs</Badge>}
								{p.signals.includes("metrics") && (
									<Badge color="severity-low">Metrics</Badge>
								)}
							</SpaceBetween>
						),
					},
					{
						id: "status",
						header: "Status",
						cell: (p) =>
							p.enabled ? (
								<StatusIndicator type="success">Enabled</StatusIndicator>
							) : (
								<StatusIndicator type="stopped">Disabled</StatusIndicator>
							),
					},
				]}
			/>
			{selected && (
				<HandleTelemetryProvider
					telemetryProviderId={selected.telemetryProviderId}
					open={dialog === "edit"}
					onOpenChange={(open) => setDialog(open ? "edit" : null)}
				/>
			)}
			<DialogAction
				open={dialog === "delete"}
				onOpenChange={(open) => setDialog(open ? "delete" : null)}
				title="Delete provider"
				confirmLabel="Delete"
				description="Every agent shipping to this provider is re-applied without it, and removed if nothing is left."
				onClick={handleDelete}
			/>
		</>
	);
};
