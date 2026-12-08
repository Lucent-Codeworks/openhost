import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { HandleSecurity } from "./handle-security";

interface Props {
	applicationId: string;
}

export const ShowSecurity = ({ applicationId }: Props) => {
	const { data, refetch, isPending } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const { mutateAsync: deleteSecurity } = api.security.delete.useMutation();
	const utils = api.useUtils();
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);

	const items = data?.security ?? [];
	const selected = items.find((s) => s.securityId === selectedId);

	return (
		<>
			<Table
				variant="container"
				loading={isPending}
				loadingText="Loading"
				items={items}
				trackBy="securityId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.securityId ?? null)
				}
				header={
					<Header
						counter={items.length ? `(${items.length})` : undefined}
						description="Require a username and password before anyone reaches this application."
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
								<HandleSecurity applicationId={applicationId} />
							</SpaceBetween>
						}
					>
						Basic auth
					</Header>
				}
				columnDefinitions={[
					{
						id: "username",
						header: "Username",
						isRowHeader: true,
						cell: (s) => <span className="font-mono">{s.username}</span>,
					},
					{
						id: "password",
						header: "Password",
						cell: (s) => (
							<SpaceBetween
								direction="horizontal"
								size="xxs"
								alignItems="center"
							>
								<span>••••••••</span>
								<CopyToClipboard
									variant="icon"
									textToCopy={s.password}
									copyButtonAriaLabel="Copy password"
									copySuccessText="Password copied"
									copyErrorText="Couldn't copy the password"
								/>
							</SpaceBetween>
						),
					},
				]}
				empty={
					<Box textAlign="center" color="inherit" padding="l">
						<b>No basic auth configured</b>
						<Box variant="p" color="inherit">
							Anyone with the URL can reach this application.
						</Box>
					</Box>
				}
			/>
			{selected && (
				<>
					<HandleSecurity
						applicationId={applicationId}
						securityId={selected.securityId}
						open={dialog === "edit"}
						onOpenChange={(o) => setDialog(o ? "edit" : null)}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(o) => setDialog(o ? "delete" : null)}
						title="Delete basic auth"
						confirmLabel="Delete"
						description={`Remove the credentials for ${selected.username}?`}
						onClick={async () => {
							await deleteSecurity({ securityId: selected.securityId })
								.then(() => {
									refetch();
									utils.application.readTraefikConfig.invalidate({
										applicationId,
									});
									setSelectedId(null);
									notify("success", { header: "Basic auth deleted" });
								})
								.catch(() =>
									notify("error", { header: "Error deleting basic auth" }),
								);
						}}
					/>
				</>
			)}
		</>
	);
};
