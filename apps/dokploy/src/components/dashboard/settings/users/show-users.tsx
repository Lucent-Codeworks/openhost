import { useCollection } from "@cloudscape-design/collection-hooks";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useState } from "react";
import { RelativeTime } from "~/components/console/shared/relative-time";
import { api, type RouterOutputs } from "~/utils/api";
import { AddUserPermissions } from "./add-permissions";
import { ChangeRole } from "./change-role";
import { RemoveUserDialog } from "./project-assignments/remove-user-dialog";

type Member = RouterOutputs["user"]["all"][number];

const RoleLabel = ({ role }: { role: string }) => (
	<Badge color={role === "owner" ? "blue" : "grey"}>{role}</Badge>
);

export const ShowUsers = () => {
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data, isPending } = api.user.all.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: session } = api.user.session.useQuery();
	const [dialog, setDialog] = useState<"role" | "permissions" | null>(null);

	const selfId = session?.user?.id;
	const currentUserRole = data?.find((m) => m.user.id === selfId)?.role;
	const canDeleteMember = permissions?.member.delete ?? false;
	// Only owners and admins see every project, so only they get the project list.
	const canManageRemoval =
		currentUserRole === "owner" || currentUserRole === "admin";

	const actionsFor = (member: Member) => {
		const isSelf = member.user.id === selfId;
		// Owners and static admins already have every capability.
		const isStaticAdminOrOwner =
			member.role === "owner" || member.role === "admin";
		const canEditPermissions = !isStaticAdminOrOwner && !isSelf;
		// Owners can change anyone but other owners; admins only members and
		// custom roles. The owner role is nontransferable.
		const canChangeRole =
			member.role !== "owner" &&
			!isSelf &&
			(currentUserRole === "owner" ||
				(currentUserRole === "admin" && member.role !== "admin"));
		// Self-hosted deletes the user entirely; cloud only unlinks them from the
		// organization.
		const canRemove =
			member.role !== "owner" &&
			!isSelf &&
			(currentUserRole === "owner" ||
				(currentUserRole === "admin" && member.role !== "admin") ||
				(canDeleteMember && !isStaticAdminOrOwner));
		return { canEditPermissions, canChangeRole, canRemove };
	};

	const [filteringText, setFilteringText] = useState("");
	const filtered = (data ?? []).filter((member) =>
		member.user.email.toLowerCase().includes(filteringText.toLowerCase()),
	);

	const columns: TableProps.ColumnDefinition<Member>[] = [
		{
			id: "email",
			header: "Email",
			isRowHeader: true,
			sortingComparator: (a, b) => a.user.email.localeCompare(b.user.email),
			cell: (member) => (
				<>
					{member.user.email}
					{member.user.id === selfId && (
						<Box variant="span" color="text-body-secondary">
							{" "}
							(you)
						</Box>
					)}
				</>
			),
		},
		{
			id: "role",
			header: "Role",
			sortingComparator: (a, b) => a.role.localeCompare(b.role),
			cell: (member) => <RoleLabel role={member.role} />,
		},
		{
			id: "status",
			header: "Status",
			cell: (member) =>
				member.user.banned ? (
					<StatusIndicator type="stopped">Deactivated</StatusIndicator>
				) : (
					<StatusIndicator type="success">Active</StatusIndicator>
				),
		},
		{
			id: "twoFactor",
			header: "Two-factor authentication",
			cell: (member) =>
				member.user.twoFactorEnabled ? (
					<StatusIndicator type="success">Enabled</StatusIndicator>
				) : (
					<StatusIndicator type="stopped">Disabled</StatusIndicator>
				),
		},
		{
			id: "created",
			header: "Created",
			sortingComparator: (a, b) =>
				new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
			cell: (member) => <RelativeTime date={member.createdAt} />,
		},
	];

	const { items, collectionProps, paginationProps } = useCollection(filtered, {
		sorting: {},
		pagination: { pageSize: 25 },
		selection: { trackBy: "id", keepSelection: false },
	});
	const selected = collectionProps.selectedItems?.[0];
	const allowed = selected ? actionsFor(selected) : null;
	const removeLabel = isCloud ? "Unlink user" : "Delete user";

	return (
		<>
			<Table
				{...collectionProps}
				variant="container"
				trackBy="id"
				selectionType="single"
				ariaLabels={{
					selectionGroupLabel: "User selection",
					itemSelectionLabel: (_, member) => `Select ${member.user.email}`,
				}}
				items={items}
				loading={isPending}
				loadingText="Loading users"
				columnDefinitions={columns}
				header={
					<Header
						variant="h2"
						counter={data ? `(${data.length})` : undefined}
						description="The people who can sign in to this organization."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<ButtonDropdown
									disabled={
										!allowed ||
										(!allowed.canChangeRole && !allowed.canEditPermissions)
									}
									items={[
										{
											id: "role",
											text: "Change role",
											disabled: !allowed?.canChangeRole,
										},
										{
											id: "permissions",
											text: "Edit permissions",
											disabled: !allowed?.canEditPermissions,
										},
									]}
									onItemClick={({ detail }) =>
										setDialog(detail.id as "role" | "permissions")
									}
								>
									Actions
								</ButtonDropdown>
								{selected && allowed?.canRemove ? (
									<RemoveUserDialog
										key={selected.id}
										memberId={selected.id}
										userId={selected.user.id}
										email={selected.user.email}
										isCloud={!!isCloud}
										canSeeAllProjects={canManageRemoval}
									>
										<Button>{removeLabel}</Button>
									</RemoveUserDialog>
								) : (
									<Button disabled>{removeLabel}</Button>
								)}
							</SpaceBetween>
						}
					>
						Users
					</Header>
				}
				filter={
					<TextFilter
						filteringText={filteringText}
						onChange={({ detail }) => setFilteringText(detail.filteringText)}
						filteringPlaceholder="Find users by email"
						filteringAriaLabel="Find users"
					/>
				}
				pagination={<Pagination {...paginationProps} />}
				empty={
					<Box textAlign="center" color="inherit">
						<SpaceBetween size="xxs">
							<b>{data?.length ? "No matches" : "No users"}</b>
							<Box variant="p" color="inherit">
								{data?.length
									? "No users match the filter."
									: "Invite users to your organization."}
							</Box>
						</SpaceBetween>
					</Box>
				}
			/>
			{selected && allowed?.canChangeRole && (
				<ChangeRole
					key={`role-${selected.id}`}
					memberId={selected.id}
					currentRole={selected.role}
					userEmail={selected.user.email}
					open={dialog === "role"}
					onOpenChange={(open) => !open && setDialog(null)}
				/>
			)}
			{selected && allowed?.canEditPermissions && (
				<AddUserPermissions
					key={`permissions-${selected.id}`}
					userId={selected.user.id}
					role={selected.role}
					open={dialog === "permissions"}
					onOpenChange={(open) => !open && setDialog(null)}
				/>
			)}
		</>
	);
};
