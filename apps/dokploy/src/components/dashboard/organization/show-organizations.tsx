import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { Logo } from "~/components/shared/logo";
import { authClient } from "~/lib/auth-client";
import { api, type RouterOutputs } from "~/utils/api";
import { OrganizationModal } from "./handle-organization";

type Organization = RouterOutputs["organization"]["all"][number];

const switchTo = async (organizationId: string) => {
	await authClient.organization.setActive({ organizationId });
	window.location.reload();
};

export const ShowOrganizations = () => {
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: user } = api.user.get.useQuery();
	const { data: session } = api.user.session.useQuery();
	const { data: active } = api.organization.active.useQuery();
	const { data, isPending, refetch } = api.organization.all.useQuery();
	const setDefault = api.organization.setDefault.useMutation();
	const remove = api.organization.delete.useMutation();
	const [selected, setSelected] = useState<Organization[]>([]);
	const [dialog, setDialog] = useState<"create" | "edit" | "delete" | null>(
		null,
	);

	const canCreate = isCloud || user?.isInstanceOwner;
	const current = selected[0];
	const isOwner = !!current && current.ownerId === session?.user?.id;
	const isDefault = (org: Organization) => org.members?.[0]?.isDefault ?? false;

	const { items, collectionProps, filterProps, filteredItemsCount } =
		useCollection(data ?? [], {
			filtering: {
				filteringFunction: (org, text) =>
					org.name.toLowerCase().includes(text.toLowerCase()),
			},
			sorting: {
				defaultState: { sortingColumn: { sortingField: "name" } },
			},
		});

	return (
		<>
			<Table
				{...collectionProps}
				variant="full-page"
				items={items}
				loading={isPending}
				loadingText="Loading organizations"
				trackBy="id"
				selectionType="single"
				selectedItems={selected}
				onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={data ? `(${data.length})` : undefined}
						description="Organizations you belong to. Your default organization opens when you sign in."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									disabled={!current || current.id === active?.id}
									onClick={() => current && void switchTo(current.id)}
								>
									Switch to
								</Button>
								<ButtonDropdown
									disabled={!current}
									items={[
										{
											id: "default",
											text: "Set as default",
											disabled: !current || isDefault(current),
										},
										{ id: "edit", text: "Edit", disabled: !isOwner },
										{ id: "delete", text: "Delete", disabled: !isOwner },
									]}
									onItemClick={async ({ detail }) => {
										if (!current) return;
										if (detail.id === "default") {
											await setDefault
												.mutateAsync({ organizationId: current.id })
												.then(() => {
													refetch();
													notify("success", {
														header: `${current.name} is now your default organization`,
													});
												})
												.catch((error) =>
													notify("error", {
														header: "Couldn't set the default organization",
														content: error?.message,
													}),
												);
										} else {
											setDialog(detail.id as "edit" | "delete");
										}
									}}
								>
									Actions
								</ButtonDropdown>
								{canCreate && (
									<Button variant="primary" onClick={() => setDialog("create")}>
										Create organization
									</Button>
								)}
							</SpaceBetween>
						}
					>
						Organizations
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find organizations"
						countText={`${filteredItemsCount ?? 0} matches`}
					/>
				}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						sortingField: "name",
						cell: (org) => (
							<span className="inline-flex items-center gap-2">
								<Logo className="size-5" logoUrl={org.logo ?? undefined} />
								{org.name}
							</span>
						),
						isRowHeader: true,
					},
					{
						id: "role",
						header: "Your role",
						cell: (org) =>
							org.ownerId === session?.user?.id
								? "Owner"
								: (org.members?.[0]?.role ?? "-"),
					},
					{
						id: "status",
						header: "Status",
						cell: (org) =>
							org.id === active?.id ? (
								<StatusIndicator type="success">Current</StatusIndicator>
							) : (
								"-"
							),
					},
					{
						id: "default",
						header: "Default",
						cell: (org) => (isDefault(org) ? "Yes" : "No"),
					},
				]}
				empty={
					<Box textAlign="center" color="inherit">
						<b>No organizations</b>
					</Box>
				}
			/>
			<OrganizationModal
				open={dialog === "create"}
				onOpenChange={(open) => !open && setDialog(null)}
			/>
			{current && (
				<>
					<OrganizationModal
						organizationId={current.id}
						open={dialog === "edit"}
						onOpenChange={(open) => !open && setDialog(null)}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(open) => !open && setDialog(null)}
						title={`Delete ${current.name}?`}
						description="This deletes the organization for every member."
						confirmLabel="Delete"
						onClick={async () => {
							await remove
								.mutateAsync({ organizationId: current.id })
								.then(() => {
									setSelected([]);
									refetch();
									notify("success", { header: `Deleted ${current.name}` });
								})
								.catch((error) =>
									notify("error", {
										header: "Couldn't delete the organization",
										content: error?.message,
									}),
								);
						}}
					/>
				</>
			)}
		</>
	);
};
