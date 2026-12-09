import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api, type RouterOutputs } from "~/utils/api";

type Importable =
	RouterOutputs["network"]["networksToSync"]["importable"][number];

interface Props {
	serverId?: string;
}

const errorText = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

export const SyncNetworks = ({ serverId }: Props) => {
	const [open, setOpen] = useState(false);
	const [selected, setSelected] = useState<Importable[]>([]);
	const utils = api.useUtils();

	const { data, isLoading, error, refetch } =
		api.network.networksToSync.useQuery({ serverId }, { enabled: open });
	const importMutation = api.network.import.useMutation();
	const removeMutation = api.network.remove.useMutation();
	const recreateMutation = api.network.recreate.useMutation();
	const resyncMutation = api.network.resync.useMutation();

	const close = () => {
		setOpen(false);
		setSelected([]);
	};

	const refresh = async () => {
		await utils.network.all.invalidate();
		await utils.network.networksToSync.invalidate();
		await refetch();
	};

	const onImport = async () => {
		try {
			const result = await importMutation.mutateAsync({
				serverId,
				names: selected.map((s) => s.name),
			});
			if (result.imported.length > 0)
				notify("success", {
					header: `Imported ${result.imported.length} ${result.imported.length === 1 ? "network" : "networks"}`,
				});
			for (const failure of result.errors)
				notify("error", {
					header: `Couldn't import ${failure.name}`,
					content: failure.error,
				});
			await utils.network.all.invalidate();
			close();
		} catch (err) {
			notify("error", {
				header: "Couldn't import the networks",
				content: errorText(err),
			});
		}
	};

	const run = async (
		action: () => Promise<unknown>,
		success: string,
		failure: string,
	) => {
		try {
			await action();
			notify("success", { header: success });
			await refresh();
		} catch (err) {
			notify("error", { header: failure, content: errorText(err) });
		}
	};

	return (
		<>
			<Button iconName="refresh" onClick={() => setOpen(true)}>
				Sync
			</Button>
			<Modal
				visible={open}
				onDismiss={close}
				size="large"
				header={
					<Header description="Import networks that exist in Docker but aren't tracked here, and clean up records whose network is gone.">
						Sync networks
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={close}
						cancelLabel="Close"
						primaryLabel={`Import selected (${selected.length})`}
						onPrimary={onImport}
						loading={importMutation.isPending}
						disabled={selected.length === 0}
					/>
				}
			>
				{error ? (
					<Alert type="error">{error.message}</Alert>
				) : isLoading ? (
					<StatusIndicator type="loading">
						Scanning Docker networks
					</StatusIndicator>
				) : (
					<SpaceBetween size="l">
						<Table
							variant="embedded"
							selectionType="multi"
							selectedItems={selected}
							onSelectionChange={({ detail }) =>
								setSelected(detail.selectedItems)
							}
							items={data?.importable ?? []}
							trackBy="name"
							header={
								<Header
									variant="h3"
									counter={`(${data?.importable.length ?? 0})`}
								>
									Found in Docker
								</Header>
							}
							empty={
								<Box textAlign="center" color="inherit">
									Nothing to import. Everything is in sync.
								</Box>
							}
							columnDefinitions={[
								{
									id: "name",
									header: "Name",
									isRowHeader: true,
									cell: (n) => n.name,
								},
								{ id: "driver", header: "Driver", cell: (n) => n.driver },
								{
									id: "subnets",
									header: "Subnets",
									cell: (n) => n.subnets.join(", ") || "-",
								},
							]}
						/>
						{!!data?.changed.length && (
							<Table
								variant="embedded"
								items={data.changed}
								trackBy="networkId"
								header={
									<Header
										variant="h3"
										counter={`(${data.changed.length})`}
										description="Deleted and recreated in Docker under the same name, so the stored attributes are outdated."
									>
										Changed
									</Header>
								}
								columnDefinitions={[
									{
										id: "name",
										header: "Name",
										isRowHeader: true,
										cell: (n) => n.name,
									},
									{
										id: "driver",
										header: "Driver",
										cell: (n) => n.driver ?? "-",
									},
									{
										id: "action",
										header: <span className="sr-only">Action</span>,
										cell: (n) => (
											<Button
												loading={resyncMutation.isPending}
												onClick={() =>
													run(
														() =>
															resyncMutation.mutateAsync({
																networkId: n.networkId,
															}),
														`${n.name} updated from Docker`,
														`Couldn't update ${n.name}`,
													)
												}
											>
												Update
											</Button>
										),
									},
								]}
							/>
						)}
						{!!data?.missing.length && (
							<Table
								variant="embedded"
								items={data.missing}
								trackBy="networkId"
								header={
									<Header
										variant="h3"
										counter={`(${data.missing.length})`}
										description="Tracked here, but the network is gone from Docker."
									>
										Missing in Docker
									</Header>
								}
								columnDefinitions={[
									{
										id: "name",
										header: "Name",
										isRowHeader: true,
										cell: (n) => n.name,
									},
									{
										id: "actions",
										header: <span className="sr-only">Actions</span>,
										cell: (n) => (
											<SpaceBetween direction="horizontal" size="xs">
												<Button
													loading={recreateMutation.isPending}
													onClick={() =>
														run(
															() =>
																recreateMutation.mutateAsync({
																	networkId: n.networkId,
																}),
															`${n.name} recreated in Docker`,
															`Couldn't recreate ${n.name}`,
														)
													}
												>
													Recreate
												</Button>
												<Button
													loading={removeMutation.isPending}
													onClick={() =>
														run(
															() =>
																removeMutation.mutateAsync({
																	networkId: n.networkId,
																}),
															`Removed the record for ${n.name}`,
															`Couldn't remove ${n.name}`,
														)
													}
												>
													Remove record
												</Button>
											</SpaceBetween>
										),
									},
								]}
							/>
						)}
					</SpaceBetween>
				)}
			</Modal>
		</>
	);
};
