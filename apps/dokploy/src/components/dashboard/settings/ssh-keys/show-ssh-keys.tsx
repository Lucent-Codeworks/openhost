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
import { HandleSSHKeys } from "./handle-ssh-keys";

type SshKey = RouterOutputs["sshKey"]["all"][number];

const COLUMNS: TableProps.ColumnDefinition<SshKey>[] = [
	{
		id: "name",
		header: "Name",
		isRowHeader: true,
		sortingField: "name",
		cell: (key) => key.name,
	},
	{
		id: "description",
		header: "Description",
		cell: (key) => key.description || "-",
	},
	{
		id: "created",
		header: "Created",
		sortingComparator: (a, b) =>
			new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
		cell: (key) => <RelativeTime date={key.createdAt} />,
	},
];

type Dialog = { kind: "edit" | "delete"; key: SshKey } | null;

export const ShowDestinations = () => {
	const { data, isPending, isFetching, refetch } = api.sshKey.all.useQuery();
	const { mutateAsync } = api.sshKey.remove.useMutation();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const [dialog, setDialog] = useState<Dialog>(null);

	const { items, collectionProps, filterProps, filteredItemsCount, actions } =
		useCollection(data ?? [], {
			filtering: {
				filteringFunction: (key, text) => {
					const needle = text.toLowerCase();
					return (
						key.name.toLowerCase().includes(needle) ||
						(key.description ?? "").toLowerCase().includes(needle)
					);
				},
			},
			sorting: { defaultState: { sortingColumn: COLUMNS[0]! } },
			selection: { trackBy: "sshKeyId", keepSelection: false },
		});
	const selected = collectionProps.selectedItems?.[0] ?? null;
	const total = data?.length ?? 0;

	const actionItems = [
		{ id: "edit", text: "Edit" },
		...(permissions?.sshKeys.delete ? [{ id: "delete", text: "Delete" }] : []),
	];

	return (
		<>
			<Table
				{...collectionProps}
				variant="full-page"
				trackBy="sshKeyId"
				selectionType="single"
				ariaLabels={{
					selectionGroupLabel: "SSH key selection",
					itemSelectionLabel: (_, key) => `Select ${key.name}`,
				}}
				items={items}
				loading={isPending}
				loadingText="Loading SSH keys"
				columnDefinitions={COLUMNS}
				header={
					<Header
						variant="h1"
						counter={isPending ? undefined : `(${total})`}
						description="Keys for reaching your servers, private Git repositories and more."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh SSH keys"
									loading={isFetching && !isPending}
									onClick={() => void refetch()}
								/>
								<ButtonDropdown
									disabled={!selected}
									items={actionItems}
									onItemClick={({ detail }) => {
										if (!selected) return;
										setDialog({
											kind: detail.id as "edit" | "delete",
											key: selected,
										});
									}}
								>
									Actions
								</ButtonDropdown>
								{permissions?.sshKeys.create && <HandleSSHKeys />}
							</SpaceBetween>
						}
					>
						SSH keys
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find SSH keys"
						filteringAriaLabel="Find SSH keys"
						countText={
							filterProps.filteringText
								? `${filteredItemsCount} ${filteredItemsCount === 1 ? "match" : "matches"}`
								: undefined
						}
					/>
				}
				empty={
					total === 0 ? (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No SSH keys</b>
								<Box variant="p" color="inherit">
									Add or generate a key to connect to servers and repositories.
								</Box>
								{permissions?.sshKeys.create && (
									<HandleSSHKeys>
										<Button>Add SSH key</Button>
									</HandleSSHKeys>
								)}
							</SpaceBetween>
						</Box>
					) : (
						<Box textAlign="center" color="inherit">
							<SpaceBetween size="m">
								<b>No matches</b>
								<Box variant="p" color="inherit">
									No SSH keys match the filter.
								</Box>
								<Button onClick={() => actions.setFiltering("")}>
									Clear filter
								</Button>
							</SpaceBetween>
						</Box>
					)
				}
			/>
			{dialog?.kind === "edit" && (
				<HandleSSHKeys
					sshKeyId={dialog.key.sshKeyId}
					open
					onOpenChange={(open) => !open && setDialog(null)}
				/>
			)}
			<DialogAction
				open={dialog?.kind === "delete"}
				onOpenChange={(open) => !open && setDialog(null)}
				title="Delete SSH key"
				confirmLabel="Delete"
				description={
					dialog
						? `Delete SSH key ${dialog.key.name}? Servers and Git providers that use it will lose access.`
						: undefined
				}
				onClick={async () => {
					if (!dialog) return;
					const { key } = dialog;
					await mutateAsync({ sshKeyId: key.sshKeyId })
						.then(() => {
							notify("success", { header: `Deleted SSH key ${key.name}` });
							refetch();
						})
						.catch(() => {
							notify("error", { header: "Couldn't delete the SSH key" });
						});
				}}
			/>
		</>
	);
};
