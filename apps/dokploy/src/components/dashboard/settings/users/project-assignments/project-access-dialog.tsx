import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useState } from "react";
import { ModalFooter } from "~/components/kit/modal-footer";
import { userName } from "~/components/shared/user-picker";
import { matchesSearch, pluralize } from "~/lib/utils";
import { api } from "~/utils/api";

interface Props {
	projectId: string;
	projectName: string;
}

/** Owners and admins reach every project; everyone else only what their permissions list. */
export const ProjectAccessDialog = ({ projectId, projectName }: Props) => {
	const [isOpen, setIsOpen] = useState(false);
	const [search, setSearch] = useState("");
	const { data: members, isPending } = api.user.all.useQuery(undefined, {
		enabled: isOpen,
	});

	const close = () => {
		setIsOpen(false);
		setSearch("");
	};

	const withAccess = (members ?? []).filter(
		(member) =>
			member.role === "owner" ||
			member.role === "admin" ||
			member.accessedProjects.includes(projectId),
	);
	const visible = withAccess.filter((member) =>
		matchesSearch(search, userName(member.user), member.user.email),
	);

	return (
		<>
			<Button
				variant="icon"
				iconName="group"
				ariaLabel={`View access to ${projectName}`}
				onClick={() => setIsOpen(true)}
			/>
			<Modal
				visible={isOpen}
				onDismiss={close}
				header={`Access to ${projectName}`}
				footer={<ModalFooter onCancel={close} cancelLabel="Close" />}
			>
				<SpaceBetween size="m">
					<Box variant="p" color="text-body-secondary">
						{isPending
							? "Loading users"
							: `${pluralize(withAccess.length, "user")}. Owners and admins can access every project.`}
					</Box>
					<Table
						variant="embedded"
						items={visible}
						trackBy="id"
						loading={isPending}
						loadingText="Loading users"
						filter={
							withAccess.length > 10 ? (
								<TextFilter
									filteringText={search}
									onChange={({ detail }) => setSearch(detail.filteringText)}
									filteringPlaceholder="Search by name or email"
									filteringAriaLabel="Search users"
								/>
							) : undefined
						}
						columnDefinitions={[
							{
								id: "name",
								header: "User",
								isRowHeader: true,
								cell: (member) => userName(member.user) || member.user.email,
							},
							{
								id: "email",
								header: "Email",
								cell: (member) => member.user.email,
							},
							{
								id: "role",
								header: "Role",
								cell: (member) => (
									<Badge color={member.role === "owner" ? "blue" : "grey"}>
										{member.role}
									</Badge>
								),
							},
						]}
						empty={
							<Box textAlign="center" color="inherit">
								{search.trim()
									? `Nothing matches "${search.trim()}"`
									: "No users"}
							</Box>
						}
					/>
				</SpaceBetween>
			</Modal>
		</>
	);
};
