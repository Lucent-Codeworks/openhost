import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import TextFilter from "@cloudscape-design/components/text-filter";
import { type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { authClient } from "~/lib/auth-client";
import { withSensitiveVerification } from "~/lib/sensitive-action";
import { matchesSearch, pluralize } from "~/lib/utils";
import { api } from "~/utils/api";
import { ResourceActions } from "./resource-actions";
import {
	emptySelection,
	filterTree,
	ResourceTree,
	type Selection,
	selectionSize,
	type TreeProject,
	useProjectTree,
} from "./resource-tree";

interface Props {
	memberId: string;
	userId: string;
	email: string;
	/** Cloud unlinks the member from the organization; self-hosted deletes the user. */
	isCloud: boolean;
	/** Owners and admins see every project, so only they get the list of assigned items. */
	canSeeAllProjects: boolean;
	/** The element that opens the dialog; omit it and use `open` instead. */
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const RemoveUserDialog = ({
	memberId,
	userId,
	email,
	isCloud,
	canSeeAllProjects,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const [isRemoving, setIsRemoving] = useState(false);
	const [selection, setSelection] = useState<Selection>(emptySelection);
	const [search, setSearch] = useState("");
	const utils = api.useUtils();
	const { projects, assigneeNames, members, isPending } = useProjectTree(
		isOpen && canSeeAllProjects,
	);
	const { data: providers } = api.gitProvider.getAll.useQuery(undefined, {
		enabled: isOpen && canSeeAllProjects,
	});
	const removeUser = api.user.remove.useMutation();

	const setOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
		if (!next) {
			setSelection(emptySelection());
			setSearch("");
		}
	};

	const verb = isCloud ? "Unlink" : "Delete";
	// A project assigned to them is theirs as a whole, so it is listed with everything inside it.
	const assignedProject = (project: TreeProject) =>
		project.assignedTo === userId;
	const theirs = (term: string) =>
		filterTree(projects, {
			project: (project) =>
				assignedProject(project) && matchesSearch(term, project.name),
			environment: (environment, project) =>
				(assignedProject(project) || environment.assignedTo === userId) &&
				matchesSearch(term, project.name, environment.name),
			service: (service, environment, project) =>
				(assignedProject(project) || service.assignedTo === userId) &&
				matchesSearch(term, project.name, environment.name, service.name),
		});
	const hasAssignedItems = theirs("").length > 0;
	const visible = theirs(search);
	const providerCount =
		providers?.filter((provider) => provider.userId === userId).length ?? 0;
	const selectedCount = selectionSize(selection);

	const onRemove = async () => {
		setIsRemoving(true);
		try {
			if (isCloud) {
				const { error } = await withSensitiveVerification(() =>
					authClient.organization.removeMember({
						memberIdOrEmail: memberId,
					}),
				);
				if (error) throw new Error(error.message || "Error unlinking user");
			} else {
				await removeUser.mutateAsync({ userId });
			}
			notify("success", {
				header: isCloud ? `Unlinked ${email}` : `Deleted ${email}`,
			});
			await Promise.all([
				utils.user.all.invalidate(),
				utils.project.allForPermissions.invalidate(),
			]);
			setOpen(false);
		} catch (error) {
			notify("error", {
				header:
					error instanceof Error
						? error.message
						: isCloud
							? "Error unlinking user"
							: "Error deleting user",
			});
		} finally {
			setIsRemoving(false);
		}
	};

	return (
		<>
			{children && <Trigger onOpen={() => setOpen(true)}>{children}</Trigger>}
			<Modal
				visible={isOpen}
				onDismiss={() => setOpen(false)}
				size={canSeeAllProjects && hasAssignedItems ? "large" : "medium"}
				header={`${verb} ${email}`}
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel={`${verb} user`}
						onPrimary={() => void onRemove()}
						loading={isRemoving}
						disabled={canSeeAllProjects && isPending}
					/>
				}
			>
				<SpaceBetween size="l">
					{!canSeeAllProjects ? (
						<Box variant="p">
							Are you sure you want to {verb.toLowerCase()} this user?
						</Box>
					) : isPending ? (
						<StatusIndicator type="loading">
							Loading assigned items
						</StatusIndicator>
					) : hasAssignedItems ? (
						<ResourceTree
							projects={visible}
							assigneeNames={assigneeNames}
							selection={selection}
							onSelectionChange={setSelection}
							isSelectable={(assignedTo, project) =>
								assignedProject(project) || assignedTo === userId
							}
							expandAll={search.trim() !== ""}
							variant="borderless"
							header={
								<Header
									variant="h3"
									counter={
										selectedCount > 0
											? `(${selectedCount} selected)`
											: undefined
									}
									description="Everything assigned to this user. Reassign, stop, start or delete what you need first. Anything you leave stays as it is and keeps running."
									actions={
										<ResourceActions
											projects={projects}
											members={members}
											selection={selection}
											onDone={() => setSelection(emptySelection())}
											excludeUserId={userId}
										/>
									}
								>
									Assigned items
								</Header>
							}
							filter={
								<TextFilter
									filteringText={search}
									onChange={({ detail }) => setSearch(detail.filteringText)}
									filteringPlaceholder="Search their projects and services"
									filteringAriaLabel="Search their projects and services"
								/>
							}
							empty={
								<Box textAlign="center" color="inherit">
									Nothing matches "{search.trim()}"
								</Box>
							}
						/>
					) : (
						<Box variant="p">Nothing is assigned to this user.</Box>
					)}
					{providerCount > 0 && (
						<Alert type="info">
							Their {pluralize(providerCount, "git provider")} will move to the
							organization owner, so services deploying from them keep working.
						</Alert>
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};
