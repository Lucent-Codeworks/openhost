import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import { formatDistanceToNow } from "date-fns";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { RelativeTime } from "~/components/console/shared/relative-time";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";
import { AddApiKey } from "./add-api-key";

type ApiKey = NonNullable<
	RouterOutputs["user"]["get"]
>["user"]["apiKeys"][number];

const COLUMNS: TableProps.ColumnDefinition<ApiKey>[] = [
	{
		id: "name",
		header: "Name",
		isRowHeader: true,
		sortingField: "name",
		cell: (key) => key.name,
	},
	{
		id: "prefix",
		header: "Prefix",
		cell: (key) => (key.prefix ? <Box variant="code">{key.prefix}</Box> : "-"),
	},
	{
		id: "created",
		header: "Created",
		sortingComparator: (a, b) =>
			new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
		cell: (key) => <RelativeTime date={key.createdAt} />,
	},
	{
		id: "expires",
		header: "Expires",
		cell: (key) =>
			key.expiresAt ? (
				<span title={new Date(key.expiresAt).toLocaleString()}>
					in {formatDistanceToNow(new Date(key.expiresAt))}
				</span>
			) : (
				"Never"
			),
	},
];

export const ShowApiKeys = () => {
	const { data, refetch } = api.user.get.useQuery();
	const { mutateAsync: deleteApiKey } = api.user.deleteApiKey.useMutation();
	const [deleting, setDeleting] = useState<ApiKey | null>(null);
	const keys = data?.user.apiKeys ?? [];

	const { items, collectionProps } = useCollection(keys, {
		sorting: {
			defaultState: { sortingColumn: COLUMNS[2]!, isDescending: true },
		},
		selection: { trackBy: "id", keepSelection: false },
	});
	const selected = collectionProps.selectedItems?.[0] ?? null;

	return (
		<>
			<Table
				{...collectionProps}
				variant="container"
				trackBy="id"
				selectionType="single"
				ariaLabels={{
					selectionGroupLabel: "API key selection",
					itemSelectionLabel: (_, key) => `Select ${key.name}`,
				}}
				items={items}
				columnDefinitions={COLUMNS}
				header={
					<Header
						variant="h2"
						counter={`(${keys.length})`}
						description="Generate and manage keys for the API and CLI."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									href="/swagger"
									target="_blank"
									iconName="external"
									iconAlign="right"
								>
									API reference
								</Button>
								<ButtonDropdown
									disabled={!selected}
									items={[{ id: "delete", text: "Delete" }]}
									onItemClick={() => setDeleting(selected)}
								>
									Actions
								</ButtonDropdown>
								<AddApiKey />
							</SpaceBetween>
						}
					>
						API and CLI keys
					</Header>
				}
				empty={
					<Box textAlign="center" color="inherit">
						<b>No API keys</b>
						<Box variant="p" color="inherit">
							Generate a key to use the API or CLI.
						</Box>
					</Box>
				}
			/>
			<DialogAction
				open={!!deleting}
				onOpenChange={(open) => !open && setDeleting(null)}
				title="Delete API key"
				confirmLabel="Delete"
				description={
					deleting
						? `Delete API key ${deleting.name}? Anything using it will lose access. You can't undo this.`
						: undefined
				}
				onClick={async () => {
					if (!deleting) return;
					try {
						await deleteApiKey({ apiKeyId: deleting.id });
						await refetch();
						notify("success", { header: `Deleted API key ${deleting.name}` });
					} catch (error) {
						notify("error", {
							header: "Couldn't delete the API key",
							content: error instanceof Error ? error.message : undefined,
						});
					}
				}}
			/>
		</>
	);
};
