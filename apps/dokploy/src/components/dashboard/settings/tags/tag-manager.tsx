import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { TagLabel } from "~/components/console/shared/tag-label";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { HandleTag } from "./handle-tag";

export const TagManager = () => {
	const utils = api.useUtils();
	const { data, isPending } = api.tag.all.useQuery();
	const { mutateAsync: deleteTag, isPending: isRemoving } =
		api.tag.remove.useMutation();
	const { data: permissions } = api.user.getPermissions.useQuery();

	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
	const tags = data ?? [];
	const selected = tags.find((t) => t.tagId === selectedId) ?? null;

	const handleDelete = async () => {
		if (!selected) return;
		try {
			await deleteTag({ tagId: selected.tagId });
			await utils.tag.all.invalidate();
			notify("success", { header: `Deleted tag ${selected.name}` });
			setSelectedId(null);
		} catch {
			notify("error", { header: "Couldn't delete the tag" });
		}
	};

	return (
		<>
			<Table
				variant="full-page"
				loading={isPending}
				loadingText="Loading tags"
				items={tags}
				trackBy="tagId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.tagId ?? null)
				}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={`(${tags.length})`}
						description="Organize and filter projects with tags."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								{permissions?.tag.delete && (
									<Button
										disabled={!selected}
										loading={isRemoving}
										onClick={() => setDialog("delete")}
									>
										Delete
									</Button>
								)}
								{permissions?.tag.update && (
									<Button
										disabled={!selected}
										onClick={() => setDialog("edit")}
									>
										Edit
									</Button>
								)}
								{permissions?.tag.create && <HandleTag />}
							</SpaceBetween>
						}
					>
						Tags
					</Header>
				}
				empty={
					<Box textAlign="center" color="inherit" padding="s">
						<SpaceBetween size="xs">
							<b>No tags</b>
							<Box color="inherit">
								Create a tag to start organizing projects.
							</Box>
						</SpaceBetween>
					</Box>
				}
				columnDefinitions={[
					{
						id: "name",
						header: "Tag",
						cell: (t) => <TagLabel name={t.name} color={t.color} />,
						isRowHeader: true,
					},
					{
						id: "color",
						header: "Color",
						cell: (t) => (t.color ? <Box variant="code">{t.color}</Box> : "-"),
					},
				]}
			/>
			{selected && (
				<HandleTag
					tagId={selected.tagId}
					open={dialog === "edit"}
					onOpenChange={(open) => setDialog(open ? "edit" : null)}
				/>
			)}
			<DialogAction
				open={dialog === "delete"}
				onOpenChange={(open) => setDialog(open ? "delete" : null)}
				title="Delete tag"
				confirmLabel="Delete"
				description={`Delete "${selected?.name ?? ""}"? It is removed from every project. This can't be undone.`}
				onClick={handleDelete}
			/>
		</>
	);
};
