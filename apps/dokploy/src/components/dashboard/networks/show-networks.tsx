import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { HandleNetwork } from "~/components/dashboard/networks/handle-network";
import { ShowNetworkConfig } from "~/components/dashboard/networks/show-network-config";
import { SyncNetworks } from "~/components/dashboard/networks/sync-networks";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";

type NetworkRow = RouterOutputs["network"]["all"][number];
type Dialog = "config" | "delete" | null;

interface Props {
	/** Selected server; undefined shows the local server. */
	serverId?: string;
}

const getIpamEntries = (row: NetworkRow) =>
	(row.ipam?.config ?? []).filter((c) => c.subnet || c.gateway || c.ipRange);

const DRIVERS = [
	{ value: "all", label: "All drivers" },
	{ value: "bridge", label: "bridge" },
	{ value: "overlay", label: "overlay" },
];

const errorText = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

export const ShowNetworks = ({ serverId }: Props) => {
	const utils = api.useUtils();
	const [verified, setVerified] = useState(false);
	const [driver, setDriver] = useState(DRIVERS[0]!);
	const [dialog, setDialog] = useState<Dialog>(null);

	const { data: networks, isLoading } = api.network.all.useQuery({ serverId });
	const { mutateAsync: removeNetwork } = api.network.remove.useMutation();
	const recreate = api.network.recreate.useMutation();

	// Same query the Sync dialog uses; "missing" says which records no
	// longer have a real network in Docker.
	const {
		data: syncStatus,
		isFetching: isVerifying,
		refetch: refetchVerify,
	} = api.network.networksToSync.useQuery({ serverId }, { enabled: verified });

	const missingIds = useMemo(
		() => new Set(syncStatus?.missing.map((m) => m.networkId) ?? []),
		[syncStatus],
	);

	const onVerify = async () => {
		setVerified(true);
		const { data: result, error } = await refetchVerify();
		if (error) {
			notify("error", {
				header: "Couldn't verify the networks",
				content: error.message,
			});
			return;
		}
		if (!result) return;
		if (result.missing.length === 0)
			notify("success", { header: "All networks exist in Docker" });
		else
			notify("warning", {
				header: `${result.missing.length} ${result.missing.length === 1 ? "network no longer exists" : "networks no longer exist"} in Docker`,
			});
	};

	const rows = (networks ?? []).filter(
		(n) => driver.value === "all" || n.driver === driver.value,
	);
	const {
		items,
		collectionProps,
		filterProps,
		filteredItemsCount,
		paginationProps,
	} = useCollection(rows, {
		filtering: {
			filteringFunction: (n, text) => {
				const query = text.toLowerCase();
				return (
					n.name.toLowerCase().includes(query) ||
					(n.ipam?.config ?? []).some((c) =>
						[c.subnet, c.gateway, c.ipRange].some((v) =>
							v?.toLowerCase().includes(query),
						),
					)
				);
			},
			empty: (
				<Box textAlign="center" color="inherit">
					<SpaceBetween size="xs">
						<b>No networks</b>
						<Box variant="p" color="inherit">
							Create Docker networks for your organization and attach them to a
							server.
						</Box>
						<HandleNetwork serverId={serverId} />
					</SpaceBetween>
				</Box>
			),
			noMatch: (
				<Box textAlign="center" color="inherit">
					No networks match the filter.
				</Box>
			),
		},
		sorting: {
			defaultState: {
				sortingColumn: { sortingField: "createdAt" },
				isDescending: true,
			},
		},
		pagination: { pageSize: 25 },
		selection: { trackBy: "networkId" },
	});
	const selected = collectionProps.selectedItems?.[0];

	const deleteNetwork = async (network: NetworkRow) => {
		try {
			await removeNetwork({ networkId: network.networkId });
			notify("success", { header: `${network.name} deleted` });
			await utils.network.all.invalidate();
			await utils.network.networksToSync.invalidate();
		} catch (error) {
			notify("error", {
				header: "Couldn't delete the network",
				content: errorText(error),
			});
		}
	};

	const recreateNetwork = async (network: NetworkRow) => {
		try {
			await recreate.mutateAsync({ networkId: network.networkId });
			notify("success", { header: `${network.name} recreated in Docker` });
			await utils.network.networksToSync.invalidate();
		} catch (error) {
			notify("error", {
				header: "Couldn't recreate the network",
				content: errorText(error),
			});
		}
	};

	return (
		<>
			<Table
				{...collectionProps}
				variant="container"
				selectionType="single"
				loading={isLoading}
				loadingText="Loading networks"
				items={items}
				trackBy="networkId"
				header={
					<Header
						variant="h2"
						counter={networks ? `(${networks.length})` : undefined}
						description="Docker networks on the selected server."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									disabled={!networks?.length}
									loading={isVerifying}
									onClick={onVerify}
								>
									Verify
								</Button>
								<SyncNetworks serverId={serverId} />
								<Button
									disabled={!selected}
									onClick={() => setDialog("config")}
								>
									View config
								</Button>
								<Button
									disabled={!selected}
									onClick={() => setDialog("delete")}
								>
									Delete
								</Button>
								<HandleNetwork serverId={serverId} />
							</SpaceBetween>
						}
					>
						Networks
					</Header>
				}
				filter={
					<div className="flex flex-wrap items-center gap-2">
						<div className="min-w-60 flex-1">
							<TextFilter
								{...filterProps}
								filteringPlaceholder="Find by name, subnet or gateway"
								countText={`${filteredItemsCount} ${filteredItemsCount === 1 ? "match" : "matches"}`}
							/>
						</div>
						<Select
							selectedOption={driver}
							onChange={({ detail }) =>
								setDriver(detail.selectedOption as typeof driver)
							}
							options={DRIVERS}
							ariaLabel="Driver"
						/>
					</div>
				}
				pagination={<Pagination {...paginationProps} />}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						isRowHeader: true,
						sortingField: "name",
						cell: (n) => n.name,
					},
					...(verified && syncStatus
						? [
								{
									id: "docker",
									header: "In Docker",
									cell: (n: NetworkRow) =>
										missingIds.has(n.networkId) ? (
											<SpaceBetween direction="horizontal" size="xs">
												<StatusIndicator type="error">Missing</StatusIndicator>
												<Button
													variant="inline-link"
													loading={recreate.isPending}
													onClick={() => recreateNetwork(n)}
												>
													Recreate
												</Button>
											</SpaceBetween>
										) : (
											<StatusIndicator>In sync</StatusIndicator>
										),
								},
							]
						: []),
					{
						id: "driver",
						header: "Driver",
						sortingField: "driver",
						cell: (n) =>
							`${n.driver} (${n.driver === "overlay" ? "swarm" : "local"})`,
					},
					{
						id: "subnet",
						header: "Subnet",
						sortingComparator: (a, b) =>
							(getIpamEntries(a)[0]?.subnet ?? "").localeCompare(
								getIpamEntries(b)[0]?.subnet ?? "",
							),
						cell: (n) => {
							const entries = getIpamEntries(n);
							if (entries.length === 0) return "Auto";
							return (
								<SpaceBetween size="xxxs">
									{entries.map((c, index) => (
										<div key={`${n.networkId}-ipam-${index}`}>
											<div>{c.subnet ?? "-"}</div>
											{(c.gateway || c.ipRange) && (
												<Box fontSize="body-s" color="text-body-secondary">
													{[
														c.gateway && `gw ${c.gateway}`,
														c.ipRange && `range ${c.ipRange}`,
													]
														.filter(Boolean)
														.join(" · ")}
												</Box>
											)}
										</div>
									))}
								</SpaceBetween>
							);
						},
					},
					{
						id: "internal",
						header: "Internal",
						sortingField: "internal",
						cell: (n) => (n.internal ? "Yes" : "No"),
					},
					{
						id: "attachable",
						header: "Attachable",
						sortingField: "attachable",
						cell: (n) => (n.attachable ? "Yes" : "No"),
					},
					{
						id: "createdAt",
						header: "Created",
						sortingField: "createdAt",
						cell: (n) => new Date(n.createdAt).toLocaleDateString(),
					},
				]}
			/>
			{selected && (
				<>
					<ShowNetworkConfig
						networkId={selected.networkId}
						networkName={selected.name}
						open={dialog === "config"}
						onClose={() => setDialog(null)}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(open) => !open && setDialog(null)}
						title={`Delete ${selected.name}?`}
						confirmLabel="Delete"
						description="The network is removed from Docker and from openhost. You can't undo this."
						onClick={() => deleteNetwork(selected)}
					/>
				</>
			)}
		</>
	);
};
