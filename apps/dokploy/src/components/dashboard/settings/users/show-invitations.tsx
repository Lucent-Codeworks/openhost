import { useCollection } from "@cloudscape-design/collection-hooks";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import copy from "copy-to-clipboard";
import { format, isPast } from "date-fns";
import { notify } from "~/components/console/notify";
import { authClient } from "~/lib/auth-client";
import { withSensitiveVerification } from "~/lib/sensitive-action";
import { api, type RouterOutputs } from "~/utils/api";
import { AddInvitation } from "./add-invitation";

type Invitation = RouterOutputs["organization"]["allInvitations"][number];

const STATUS: Record<string, StatusIndicatorProps.Type> = {
	pending: "pending",
	accepted: "success",
	rejected: "stopped",
	canceled: "error",
};

const isExpired = (invitation: Invitation) =>
	isPast(new Date(invitation.expiresAt));

const COLUMNS: TableProps.ColumnDefinition<Invitation>[] = [
	{
		id: "email",
		header: "Email",
		isRowHeader: true,
		sortingComparator: (a, b) => a.email.localeCompare(b.email),
		cell: (invitation) => invitation.email,
	},
	{
		id: "role",
		header: "Role",
		cell: (invitation) => (
			<Badge color={invitation.role === "owner" ? "blue" : "grey"}>
				{invitation.role}
			</Badge>
		),
	},
	{
		id: "status",
		header: "Status",
		cell: (invitation) => (
			<StatusIndicator type={STATUS[invitation.status] ?? "info"}>
				{invitation.status.charAt(0).toUpperCase() + invitation.status.slice(1)}
			</StatusIndicator>
		),
	},
	{
		id: "expires",
		header: "Expires",
		sortingComparator: (a, b) =>
			new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime(),
		cell: (invitation) => (
			<>
				{format(new Date(invitation.expiresAt), "PPpp")}
				{isExpired(invitation) && (
					<Box variant="span" color="text-body-secondary">
						{" "}
						(expired)
					</Box>
				)}
			</>
		),
	},
];

export const ShowInvitations = () => {
	const { data, isPending, refetch } =
		api.organization.allInvitations.useQuery();

	const { mutateAsync: removeInvitation } =
		api.organization.removeInvitation.useMutation();

	const { items, collectionProps, paginationProps } = useCollection(
		data ?? [],
		{
			sorting: {},
			pagination: { pageSize: 25 },
			selection: { trackBy: "id", keepSelection: false },
		},
	);
	const selected = collectionProps.selectedItems?.[0];
	const isOpenInvitation =
		!!selected && !isExpired(selected) && selected.status === "pending";

	const onAction = async (id: string) => {
		if (!selected) return;
		if (id === "copy") {
			copy(`${origin}/invitation?token=${selected.id}`);
			notify("success", { header: "Copied the invitation link" });
		} else if (id === "cancel") {
			const result = await withSensitiveVerification(() =>
				authClient.organization.cancelInvitation({
					invitationId: selected.id,
				}),
			);
			if (result.error) {
				notify("error", {
					header: "Couldn't cancel the invitation",
					content: result.error.message,
				});
			} else {
				notify("success", { header: "Canceled the invitation" });
				refetch();
			}
		} else if (id === "remove") {
			await removeInvitation({ invitationId: selected.id })
				.then(() => {
					refetch();
					notify("success", { header: "Removed the invitation" });
				})
				.catch((error: Error) => {
					notify("error", {
						header: "Couldn't remove the invitation",
						content: error.message,
					});
				});
		}
	};

	return (
		<Table
			{...collectionProps}
			variant="container"
			trackBy="id"
			selectionType="single"
			ariaLabels={{
				selectionGroupLabel: "Invitation selection",
				itemSelectionLabel: (_, invitation) => `Select ${invitation.email}`,
			}}
			items={items}
			loading={isPending}
			loadingText="Loading invitations"
			columnDefinitions={COLUMNS}
			header={
				<Header
					variant="h2"
					counter={data ? `(${data.length})` : undefined}
					description="Invite people to join your organization."
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<ButtonDropdown
								disabled={!selected}
								items={[
									{
										id: "copy",
										text: "Copy invitation link",
										disabled: !isOpenInvitation,
									},
									{
										id: "cancel",
										text: "Cancel invitation",
										disabled: !isOpenInvitation,
									},
									{ id: "remove", text: "Remove invitation" },
								]}
								onItemClick={({ detail }) => void onAction(detail.id)}
							>
								Actions
							</ButtonDropdown>
							<AddInvitation />
						</SpaceBetween>
					}
				>
					Invitations
				</Header>
			}
			pagination={<Pagination {...paginationProps} />}
			empty={
				<Box textAlign="center" color="inherit">
					<SpaceBetween size="m">
						<SpaceBetween size="xxs">
							<b>No invitations</b>
							<Box variant="p" color="inherit">
								Invite users to your organization.
							</Box>
						</SpaceBetween>
						<AddInvitation>
							<Button>Add invitation</Button>
						</AddInvitation>
					</SpaceBetween>
				</Box>
			}
		/>
	);
};
