import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { RelativeTime } from "~/components/console/shared/relative-time";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";
import {
	HandleNotifications,
	type NotificationType,
	notificationsMap,
} from "./handle-notifications";

type Notification = RouterOutputs["notification"]["all"][number];

const EVENTS = [
	"appDeploy",
	"appBuildError",
	"databaseBackup",
	"volumeBackup",
	"dokployRestart",
	"dokployBackup",
	"dockerCleanup",
	"serverThreshold",
] as const;

const typeOf = (n: Notification) =>
	notificationsMap[n.notificationType as NotificationType];

const eventCount = (n: Notification) =>
	EVENTS.filter((event) => (n as Record<string, unknown>)[event] === true)
		.length;

const COLUMNS: TableProps.ColumnDefinition<Notification>[] = [
	{
		id: "name",
		header: "Name",
		isRowHeader: true,
		sortingField: "name",
		cell: (n) => (
			<div className="flex min-w-0 items-center gap-2">
				{typeOf(n)?.icon}
				<Box fontWeight="bold">{n.name}</Box>
			</div>
		),
	},
	{
		id: "type",
		header: "Provider",
		sortingField: "notificationType",
		cell: (n) => typeOf(n)?.label ?? n.notificationType,
	},
	{
		id: "events",
		header: "Events",
		sortingComparator: (a, b) => eventCount(a) - eventCount(b),
		cell: (n) => {
			const count = eventCount(n);
			return count === 0 ? "None" : `${count} of ${EVENTS.length}`;
		},
	},
	{
		id: "created",
		header: "Created",
		sortingComparator: (a, b) =>
			new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
		cell: (n) => <RelativeTime date={n.createdAt} />,
	},
];

export const ShowNotifications = () => {
	const { data, isPending, isFetching, refetch } =
		api.notification.all.useQuery();
	const { mutateAsync } = api.notification.remove.useMutation();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const [dialog, setDialog] = useState<"create" | "edit" | "delete" | null>(
		null,
	);
	const close = (open: boolean) => !open && setDialog(null);

	const { items, collectionProps, filterProps, filteredItemsCount, actions } =
		useCollection(data ?? [], {
			filtering: {
				filteringFunction: (item, text) => {
					const needle = text.toLowerCase();
					return [item.name, typeOf(item)?.label ?? item.notificationType]
						.join(" ")
						.toLowerCase()
						.includes(needle);
				},
			},
			sorting: { defaultState: { sortingColumn: COLUMNS[0]! } },
			selection: { trackBy: "notificationId", keepSelection: false },
		});
	const selected = collectionProps.selectedItems?.[0];
	const total = data?.length ?? 0;
	const canCreate = !!permissions?.notification.create;

	const actionItems = [
		{ id: "edit", text: "Edit" },
		...(permissions?.notification.delete
			? [{ id: "delete", text: "Delete" }]
			: []),
	];

	return (
		<>
			<Table
				{...collectionProps}
				variant="full-page"
				trackBy="notificationId"
				selectionType="single"
				ariaLabels={{
					selectionGroupLabel: "Notification selection",
					itemSelectionLabel: (_, n) => `Select ${n.name}`,
				}}
				items={items}
				loading={isPending}
				loadingText="Loading notifications"
				columnDefinitions={COLUMNS}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={isPending ? undefined : `(${total})`}
						description="Send deployment, backup and server alerts to Slack, Discord, Telegram, Teams, email and other channels."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh notifications"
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
										Add notification
									</Button>
								)}
							</SpaceBetween>
						}
					>
						Notifications
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find notifications"
						filteringAriaLabel="Find notifications"
						countText={`${filteredItemsCount ?? 0} ${filteredItemsCount === 1 ? "match" : "matches"}`}
					/>
				}
				empty={
					total === 0 ? (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No notifications</b>
								<Box variant="p" color="inherit">
									Add at least one provider to receive notifications.
								</Box>
								{canCreate && (
									<Button onClick={() => setDialog("create")}>
										Add notification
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
			<HandleNotifications open={dialog === "create"} onOpenChange={close} />
			{selected && dialog === "edit" && (
				<HandleNotifications
					notificationId={selected.notificationId}
					open
					onOpenChange={close}
				/>
			)}
			{selected && (
				<DialogAction
					open={dialog === "delete"}
					onOpenChange={close}
					title={`Delete ${selected.name}?`}
					confirmLabel="Delete"
					description="You'll stop receiving these notifications. You can't undo this action."
					onClick={async () => {
						await mutateAsync({ notificationId: selected.notificationId })
							.then(() => {
								notify("success", {
									header: `Deleted notification ${selected.name}`,
								});
								refetch();
							})
							.catch(() => {
								notify("error", { header: "Couldn't delete the notification" });
							});
					}}
				/>
			)}
		</>
	);
};
