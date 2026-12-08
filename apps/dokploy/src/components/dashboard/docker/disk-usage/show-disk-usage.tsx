import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";

type DiskUsageItem = RouterOutputs["dockerDiskUsage"]["getDiskUsage"][number];

interface Props {
	serverId?: string;
}

const STATS = [
	{ type: "Images", title: "Images" },
	{ type: "Containers", title: "Containers" },
	{ type: "Local Volumes", title: "Volumes" },
	{ type: "Build Cache", title: "Build cache" },
];

const Stat = ({
	title,
	item,
	loading,
}: {
	title: string;
	item?: DiskUsageItem;
	loading: boolean;
}) => (
	<div>
		<Box variant="awsui-key-label">{title}</Box>
		{loading ? (
			<Spinner />
		) : (
			<>
				<Box variant="awsui-value-large">{item?.size ?? "-"}</Box>
				<Box fontSize="body-s" color="text-body-secondary">
					{item?.totalCount ?? 0} total · {item?.active ?? 0} active ·{" "}
					{item?.reclaimable ?? "-"} reclaimable
				</Box>
			</>
		)}
	</div>
);

export const ShowDiskUsage = ({ serverId }: Props) => {
	const utils = api.useUtils();
	const { data: diskUsage, isLoading: isLoadingDiskUsage } =
		api.dockerDiskUsage.getDiskUsage.useQuery({ serverId });
	const {
		data: buildCache,
		isLoading: isLoadingBuildCache,
		isFetching,
		refetch,
	} = api.dockerDiskUsage.getBuildCache.useQuery({ serverId });
	const { mutateAsync: pruneBuildCache, isPending: isPruning } =
		api.dockerDiskUsage.pruneBuildCache.useMutation();
	const [pruneOpen, setPruneOpen] = useState(false);

	const usageByType = useMemo(
		() => new Map((diskUsage ?? []).map((item) => [item.type, item])),
		[diskUsage],
	);

	const {
		items,
		collectionProps,
		filterProps,
		filteredItemsCount,
		paginationProps,
	} = useCollection(buildCache ?? [], {
		filtering: {
			fields: ["id", "type", "description"],
			empty: (
				<Box textAlign="center" color="inherit">
					<b>No build cache</b>
					<Box variant="p" color="inherit">
						Layers cached by "docker build" on this server appear here.
					</Box>
				</Box>
			),
			noMatch: (
				<Box textAlign="center" color="inherit">
					No cache entries match the filter.
				</Box>
			),
		},
		sorting: {
			defaultState: {
				sortingColumn: { sortingField: "sizeBytes" },
				isDescending: true,
			},
		},
		pagination: { pageSize: 25 },
	});

	const handlePrune = async () => {
		try {
			await pruneBuildCache({ serverId });
			notify("success", { header: "Build cache pruned" });
			await Promise.all([
				utils.dockerDiskUsage.getBuildCache.invalidate(),
				utils.dockerDiskUsage.getDiskUsage.invalidate(),
			]);
		} catch (error) {
			notify("error", {
				header: "Couldn't prune the build cache",
				content: error instanceof Error ? error.message : "Unknown error",
			});
		}
	};

	return (
		<SpaceBetween size="l">
			<Container
				header={
					<Header variant="h2" description="Space Docker uses on the server.">
						Disk usage
					</Header>
				}
			>
				<ColumnLayout columns={4} variant="text-grid" minColumnWidth={160}>
					{STATS.map((stat) => (
						<Stat
							key={stat.type}
							title={stat.title}
							item={usageByType.get(stat.type)}
							loading={isLoadingDiskUsage}
						/>
					))}
				</ColumnLayout>
			</Container>
			<Table
				{...collectionProps}
				variant="container"
				loading={isLoadingBuildCache}
				loadingText="Loading the build cache"
				items={items}
				trackBy="id"
				header={
					<Header
						variant="h2"
						counter={buildCache ? `(${buildCache.length})` : undefined}
						description="Cache layers kept by the Docker builder on the selected server."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh the build cache"
									loading={isFetching && !isLoadingBuildCache}
									onClick={() => refetch()}
								/>
								<Button
									loading={isPruning}
									disabled={!buildCache?.length}
									onClick={() => setPruneOpen(true)}
								>
									Prune build cache
								</Button>
							</SpaceBetween>
						}
					>
						Build cache
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find by ID, type or description"
						countText={`${filteredItemsCount} ${filteredItemsCount === 1 ? "match" : "matches"}`}
					/>
				}
				pagination={<Pagination {...paginationProps} />}
				columnDefinitions={[
					{
						id: "id",
						header: "Cache ID",
						isRowHeader: true,
						sortingField: "id",
						cell: (e) => <Box variant="code">{e.id.slice(0, 16)}</Box>,
					},
					{
						id: "type",
						header: "Type",
						sortingField: "type",
						cell: (e) => e.type,
					},
					{
						id: "description",
						header: "Description",
						cell: (e) => (
							<span className="block max-w-96 truncate" title={e.description}>
								{e.description || "-"}
							</span>
						),
					},
					{
						id: "size",
						header: "Size",
						sortingField: "sizeBytes",
						cell: (e) => e.size,
					},
					{ id: "created", header: "Created", cell: (e) => e.createdSince },
					{ id: "lastUsed", header: "Last used", cell: (e) => e.lastUsedSince },
					{
						id: "usage",
						header: "Usage",
						sortingField: "usageCount",
						cell: (e) => e.usageCount,
					},
					{
						id: "flags",
						header: "Flags",
						cell: (e) =>
							[e.inUse && "In use", e.shared && "Shared"]
								.filter(Boolean)
								.join(", ") || "-",
					},
				]}
			/>
			<DialogAction
				open={pruneOpen}
				onOpenChange={setPruneOpen}
				title="Prune the build cache?"
				confirmLabel="Prune"
				description="Removes every build cache entry that isn't in use. You can't undo this."
				onClick={handlePrune}
			/>
		</SpaceBetween>
	);
};
