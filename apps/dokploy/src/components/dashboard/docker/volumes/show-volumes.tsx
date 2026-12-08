import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { FilesExplorerModal } from "~/components/dashboard/docker/files/files-explorer-modal";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";

type VolumeRow = RouterOutputs["dockerVolume"]["getVolumes"][number];
type Dialog = "files" | "config" | "delete" | null;

interface Props {
	serverId?: string;
}

const SIZE_UNITS: Record<string, number> = {
	b: 1,
	kb: 1e3,
	mb: 1e6,
	gb: 1e9,
	tb: 1e12,
};

const parseSize = (size?: string | null) => {
	if (!size) return -1;
	const match = /^([\d.]+)\s*([a-zA-Z]+)$/.exec(size.trim());
	if (!match?.[1] || !match[2]) return -1;
	return Number(match[1]) * (SIZE_UNITS[match[2].toLowerCase()] ?? 1);
};

const ShowVolumeConfig = ({
	volumeName,
	serverId,
	open,
	onClose,
}: {
	volumeName: string;
	serverId?: string;
	open: boolean;
	onClose: () => void;
}) => {
	const { data, isLoading, error } = api.dockerVolume.getVolumeConfig.useQuery(
		{ volumeName, serverId },
		{ enabled: open },
	);
	return (
		<Modal
			visible={open}
			onDismiss={onClose}
			size="large"
			header={
				<Header description={`docker volume inspect ${volumeName}`}>
					Volume config
				</Header>
			}
			footer={<ModalFooter onCancel={onClose} cancelLabel="Close" />}
		>
			{error ? (
				<Alert type="error">{error.message}</Alert>
			) : isLoading ? (
				<StatusIndicator type="loading">Loading the config</StatusIndicator>
			) : (
				<CodeEditor
					language="json"
					lineWrapping
					lineNumbers={false}
					readOnly
					wrapperClassName="h-[60vh] font-mono"
					value={JSON.stringify(data, null, 2)}
				/>
			)}
		</Modal>
	);
};

export const ShowVolumes = ({ serverId }: Props) => {
	const utils = api.useUtils();
	const {
		data: volumes,
		isLoading,
		isFetching,
		refetch,
	} = api.dockerVolume.getVolumes.useQuery({ serverId });
	const { data: sizes, isLoading: isLoadingSizes } =
		api.dockerVolume.getVolumesSize.useQuery({ serverId });
	const { mutateAsync: removeVolume } =
		api.dockerVolume.removeVolume.useMutation();
	const [dialog, setDialog] = useState<Dialog>(null);

	const sizeByName = useMemo(
		() => new Map((sizes ?? []).map((entry) => [entry.name, entry.size])),
		[sizes],
	);

	const {
		items,
		collectionProps,
		filterProps,
		filteredItemsCount,
		paginationProps,
	} = useCollection(volumes ?? [], {
		filtering: {
			fields: ["Name"],
			empty: (
				<Box textAlign="center" color="inherit">
					No volumes.
				</Box>
			),
			noMatch: (
				<Box textAlign="center" color="inherit">
					No volumes match the filter.
				</Box>
			),
		},
		sorting: { defaultState: { sortingColumn: { sortingField: "Name" } } },
		pagination: { pageSize: 25 },
		selection: { trackBy: "Name" },
	});
	const selected = collectionProps.selectedItems?.[0];

	const close = () => setDialog(null);

	return (
		<>
			<Table
				{...collectionProps}
				variant="full-page"
				stickyHeader
				selectionType="single"
				loading={isLoading}
				loadingText="Loading volumes"
				items={items}
				trackBy="Name"
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={volumes ? `(${volumes.length})` : undefined}
						description="Docker volumes on the selected server."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh volumes"
									loading={isFetching && !isLoading}
									onClick={() => refetch()}
								/>
								<Button disabled={!selected} onClick={() => setDialog("files")}>
									Browse files
								</Button>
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
							</SpaceBetween>
						}
					>
						Volumes
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find volumes"
						countText={`${filteredItemsCount} ${filteredItemsCount === 1 ? "match" : "matches"}`}
					/>
				}
				pagination={<Pagination {...paginationProps} />}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						isRowHeader: true,
						sortingField: "Name",
						cell: (v) => (
							<span className="block max-w-72 truncate" title={v.Name}>
								{v.Name}
							</span>
						),
					},
					{
						id: "driver",
						header: "Driver",
						sortingField: "Driver",
						cell: (v) => v.Driver,
					},
					{
						id: "scope",
						header: "Scope",
						sortingField: "Scope",
						cell: (v) => v.Scope,
					},
					{
						id: "size",
						header: "Size",
						sortingComparator: (a, b) =>
							parseSize(sizeByName.get(a.Name)) -
							parseSize(sizeByName.get(b.Name)),
						cell: (v) =>
							isLoadingSizes ? <Spinner /> : (sizeByName.get(v.Name) ?? "-"),
					},
					{
						id: "mountpoint",
						header: "Mountpoint",
						sortingField: "Mountpoint",
						cell: (v) => (
							<span className="block max-w-80 truncate" title={v.Mountpoint}>
								<Box variant="code">{v.Mountpoint}</Box>
							</span>
						),
					},
				]}
			/>
			{selected && (
				<>
					<FilesExplorerModal
						volumeName={selected.Name}
						serverId={serverId}
						open={dialog === "files"}
						onOpenChange={(open) => !open && close()}
					/>
					<ShowVolumeConfig
						volumeName={selected.Name}
						serverId={serverId}
						open={dialog === "config"}
						onClose={close}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(open) => !open && close()}
						title={`Delete ${selected.Name}?`}
						confirmLabel="Delete"
						description="The volume and its data are removed from Docker. You can't undo this."
						onClick={async () => {
							try {
								await removeVolume({ volumeName: selected.Name, serverId });
								notify("success", { header: "Volume deleted" });
								await utils.dockerVolume.getVolumes.invalidate();
							} catch (error) {
								notify("error", {
									header: "Couldn't delete the volume",
									content:
										error instanceof Error ? error.message : "Unknown error",
								});
							}
						}}
					/>
				</>
			)}
		</>
	);
};
