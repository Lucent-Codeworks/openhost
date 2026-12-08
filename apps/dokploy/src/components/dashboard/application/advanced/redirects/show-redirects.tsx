import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { HandleRedirect } from "./handle-redirect";

interface Props {
	applicationId: string;
}

export const ShowRedirects = ({ applicationId }: Props) => {
	const { data, refetch, isPending } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const { mutateAsync: deleteRedirect } = api.redirects.delete.useMutation();
	const utils = api.useUtils();
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);

	const items = data?.redirects ?? [];
	const selected = items.find((r) => r.redirectId === selectedId);

	return (
		<>
			<Table
				variant="container"
				loading={isPending}
				loadingText="Loading redirects"
				items={items}
				trackBy="redirectId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.redirectId ?? null)
				}
				header={
					<Header
						counter={items.length ? `(${items.length})` : undefined}
						description="Send matching requests to another URL."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									disabled={!selected}
									onClick={() => setDialog("delete")}
								>
									Delete
								</Button>
								<Button disabled={!selected} onClick={() => setDialog("edit")}>
									Edit
								</Button>
								<HandleRedirect applicationId={applicationId} />
							</SpaceBetween>
						}
					>
						Redirects
					</Header>
				}
				columnDefinitions={[
					{
						id: "regex",
						header: "Regex",
						isRowHeader: true,
						cell: (r) => <span className="font-mono">{r.regex}</span>,
					},
					{
						id: "replacement",
						header: "Replacement",
						cell: (r) => <span className="font-mono">{r.replacement}</span>,
					},
					{
						id: "permanent",
						header: "Type",
						cell: (r) => (r.permanent ? "Permanent" : "Temporary"),
					},
				]}
				empty={
					<Box textAlign="center" color="inherit" padding="l">
						<b>No redirects</b>
					</Box>
				}
			/>
			{selected && (
				<>
					<HandleRedirect
						applicationId={applicationId}
						redirectId={selected.redirectId}
						open={dialog === "edit"}
						onOpenChange={(o) => setDialog(o ? "edit" : null)}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(o) => setDialog(o ? "delete" : null)}
						title="Delete redirect"
						confirmLabel="Delete"
						description={`Delete the redirect for ${selected.regex}?`}
						onClick={async () => {
							await deleteRedirect({ redirectId: selected.redirectId })
								.then(() => {
									refetch();
									utils.application.readTraefikConfig.invalidate({
										applicationId,
									});
									setSelectedId(null);
									notify("success", { header: "Redirect deleted" });
								})
								.catch(() =>
									notify("error", { header: "Error deleting redirect" }),
								);
						}}
					/>
				</>
			)}
		</>
	);
};
