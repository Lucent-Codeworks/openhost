import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { RelativeTime } from "~/components/console/shared/relative-time";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";
import { S3_PROVIDERS } from "./constants";
import { HandleDestinations } from "./handle-destinations";

type Destination = RouterOutputs["destination"]["all"][number];

const providerName = (key: string | null) =>
	S3_PROVIDERS.find((p) => p.key === key)?.name ?? key ?? "-";

const COLUMNS: TableProps.ColumnDefinition<Destination>[] = [
	{
		id: "name",
		header: "Name",
		isRowHeader: true,
		sortingField: "name",
		cell: (d) => d.name,
	},
	{
		id: "provider",
		header: "Provider",
		cell: (d) => providerName(d.provider),
	},
	{
		id: "bucket",
		header: "Bucket",
		sortingField: "bucket",
		cell: (d) => d.bucket,
	},
	{
		id: "encryption",
		header: "Encryption",
		cell: (d) =>
			d.encryptionEnabled ? (
				<StatusIndicator type="success">Encrypted</StatusIndicator>
			) : (
				<StatusIndicator type="stopped">Not encrypted</StatusIndicator>
			),
	},
	{
		id: "created",
		header: "Created",
		sortingComparator: (a, b) =>
			new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
		cell: (d) => <RelativeTime date={d.createdAt} />,
	},
];

export const ShowDestinations = () => {
	const { data, isPending, isFetching, refetch } =
		api.destination.all.useQuery();
	const { mutateAsync } = api.destination.remove.useMutation();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const [dialog, setDialog] = useState<"create" | "edit" | "delete" | null>(
		null,
	);

	const { items, collectionProps, filterProps, filteredItemsCount, actions } =
		useCollection(data ?? [], {
			filtering: {
				filteringFunction: (item, text) => {
					const needle = text.toLowerCase();
					return [item.name, item.bucket, providerName(item.provider)].some(
						(value) => value.toLowerCase().includes(needle),
					);
				},
			},
			sorting: {
				defaultState: { sortingColumn: COLUMNS[0]! },
			},
			selection: { trackBy: "destinationId", keepSelection: false },
		});
	const selected = collectionProps.selectedItems?.[0];
	const total = data?.length ?? 0;
	const canCreate = !!permissions?.destination.create;

	const actionItems = [
		{ id: "edit", text: "Edit" },
		...(permissions?.destination.delete
			? [{ id: "delete", text: "Delete" }]
			: []),
	];

	return (
		<>
			<Table
				{...collectionProps}
				variant="full-page"
				trackBy="destinationId"
				selectionType="single"
				ariaLabels={{
					selectionGroupLabel: "Destination selection",
					itemSelectionLabel: (_, d) => `Select ${d.name}`,
				}}
				items={items}
				loading={isPending}
				loadingText="Loading destinations"
				columnDefinitions={COLUMNS}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={isPending ? undefined : `(${total})`}
						description="S3-compatible buckets for your backups, such as AWS S3, Cloudflare R2, Wasabi or DigitalOcean Spaces."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh destinations"
									loading={isFetching && !isPending}
									onClick={() => void refetch()}
								/>
								<ButtonDropdown
									disabled={!selected}
									items={actionItems}
									onItemClick={({ detail }) =>
										setDialog(detail.id as "edit" | "delete")
									}
								>
									Actions
								</ButtonDropdown>
								{canCreate && (
									<Button variant="primary" onClick={() => setDialog("create")}>
										Create destination
									</Button>
								)}
							</SpaceBetween>
						}
					>
						S3 destinations
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find destinations"
						filteringAriaLabel="Find destinations"
						countText={`${filteredItemsCount ?? 0} ${filteredItemsCount === 1 ? "match" : "matches"}`}
					/>
				}
				empty={
					total === 0 ? (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No destinations</b>
								<Box variant="p" color="inherit">
									Backups need at least one destination to upload to.
								</Box>
								{canCreate && (
									<Button onClick={() => setDialog("create")}>
										Create destination
									</Button>
								)}
							</SpaceBetween>
						</Box>
					) : (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No matches</b>
								<Button onClick={() => actions.setFiltering("")}>
									Clear filter
								</Button>
							</SpaceBetween>
						</Box>
					)
				}
			/>
			<HandleDestinations
				open={dialog === "create"}
				onOpenChange={(open) => !open && setDialog(null)}
			/>
			{selected && (
				<HandleDestinations
					destinationId={selected.destinationId}
					open={dialog === "edit"}
					onOpenChange={(open) => !open && setDialog(null)}
				/>
			)}
			{selected && (
				<DialogAction
					open={dialog === "delete"}
					onOpenChange={(open) => !open && setDialog(null)}
					title={`Delete ${selected.name}?`}
					confirmLabel="Delete"
					description={
						selected.encryptionKey === null
							? "Backups that use this destination will stop working. You can't undo this action."
							: "This destination has an encryption key. Deleting it removes the only copy of the key stored in openhost, and encrypted backups can't be restored without it. Make sure the key is stored elsewhere."
					}
					onClick={async () => {
						await mutateAsync({ destinationId: selected.destinationId })
							.then(() => {
								notify("success", {
									header: `Deleted destination ${selected.name}`,
								});
								refetch();
							})
							.catch(() => {
								notify("error", { header: "Couldn't delete the destination" });
							});
					}}
				/>
			)}
		</>
	);
};
