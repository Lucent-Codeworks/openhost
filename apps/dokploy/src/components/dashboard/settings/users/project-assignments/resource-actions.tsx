import Box from "@cloudscape-design/components/box";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { DialogAction } from "~/components/shared/dialog-action";
import { userName } from "~/components/shared/user-picker";
import { pluralize } from "~/lib/utils";
import { api, type RouterOutputs } from "~/utils/api";
import {
	type Selection,
	selectionSize,
	type TreeProject,
} from "./resource-tree";
import { useResourceActions } from "./use-resource-actions";

interface Props {
	/** The full, unfiltered tree, used to resolve what is selected. */
	projects: TreeProject[];
	/** Organization members, the possible reassign targets. */
	members: RouterOutputs["user"]["all"];
	selection: Selection;
	onDone: () => void;
	/** Left out of the reassign targets, e.g. the user being removed. */
	excludeUserId?: string;
}

const resolveSelection = (projects: TreeProject[], selection: Selection) => {
	const environments = projects.flatMap((project) =>
		project.environments.map((environment) => ({ project, environment })),
	);
	return {
		projects: projects
			.filter((project) => selection.projects.has(project.projectId))
			.map((project) => ({ id: project.projectId, name: project.name })),
		environments: environments
			.filter(({ environment }) =>
				selection.environments.has(environment.environmentId),
			)
			.map(({ project, environment }) => ({
				id: environment.environmentId,
				name: `${project.name} / ${environment.name}`,
				projectId: project.projectId,
				isDefault: environment.isDefault,
			})),
		services: environments.flatMap(({ project, environment }) =>
			environment.services
				.filter((service) => selection.services.has(service.id))
				.map((service) => ({
					id: service.id,
					type: service.type,
					name: service.name,
					environmentId: environment.environmentId,
					projectId: project.projectId,
				})),
		),
	};
};

/**
 * Deleting a project or environment deletes everything inside it, whoever it
 * is assigned to. Services go through their own delete (it cleans up
 * containers); a project delete then removes its environments with it. A
 * default environment can't be deleted, so selecting one deletes only what is
 * inside it.
 */
const resolveDeletion = (
	projects: TreeProject[],
	selected: ReturnType<typeof resolveSelection>,
) => {
	const projectIds = new Set(selected.projects.map((project) => project.id));
	const environments = selected.environments.filter(
		(env) => !projectIds.has(env.projectId),
	);
	const environmentIds = new Set(environments.map((env) => env.id));
	const services = new Map(selected.services.map((s) => [s.id, s]));
	for (const project of projects) {
		for (const environment of project.environments) {
			if (
				!projectIds.has(project.projectId) &&
				!environmentIds.has(environment.environmentId)
			) {
				continue;
			}
			for (const service of environment.services) {
				services.set(service.id, {
					id: service.id,
					type: service.type,
					name: service.name,
					environmentId: environment.environmentId,
					projectId: project.projectId,
				});
			}
		}
	}
	return {
		services: [...services.values()],
		environments: environments.filter((env) => !env.isDefault),
		projects: selected.projects,
	};
};

/** Members as Select options: name (or email) with the email and role beside it. */
export const memberOptions = (members: RouterOutputs["user"]["all"]) =>
	members.map((member) => {
		const name = userName(member.user);
		return {
			value: member.user.id,
			label: name || member.user.email,
			description: name ? member.user.email : undefined,
			tags: [member.role],
		};
	});

export const ResourceActions = ({
	projects,
	members,
	selection,
	onDone,
	excludeUserId,
}: Props) => {
	const [isBusy, setIsBusy] = useState(false);
	const [dialog, setDialog] = useState<"reassign" | "delete" | null>(null);
	const [assignee, setAssignee] = useState("");
	const reassign = api.project.reassign.useMutation();
	const { startServices, stopServices, deleteResources, refresh } =
		useResourceActions();

	const selected = resolveSelection(projects, selection);
	const count = selectionSize(selection);

	// The selection is only cleared when the action went through.
	const run = async (action: () => Promise<unknown>) => {
		setIsBusy(true);
		try {
			await action();
			onDone();
		} catch (error) {
			notify("error", {
				header: error instanceof Error ? error.message : "Action failed",
			});
		} finally {
			setIsBusy(false);
		}
	};

	const closeReassign = () => {
		setDialog(null);
		setAssignee("");
	};

	const onReassign = () =>
		run(async () => {
			await reassign.mutateAsync({
				userId: assignee,
				projectIds: selected.projects.map((project) => project.id),
				environmentIds: selected.environments.map((env) => env.id),
				services: selected.services.map(({ id, type }) => ({ id, type })),
			});
			notify("success", { header: `Reassigned ${pluralize(count, "item")}` });
			closeReassign();
			await refresh();
		});

	const deletion = resolveDeletion(projects, selected);
	const noServices = selected.services.length === 0;
	const userOptions = memberOptions(
		members.filter(
			(member) => !member.user.banned && member.user.id !== excludeUserId,
		),
	);

	return (
		<>
			<ButtonDropdown
				disabled={count === 0}
				loading={isBusy}
				items={[
					{ id: "reassign", text: "Reassign" },
					{ id: "start", text: "Start services", disabled: noServices },
					{ id: "stop", text: "Stop services", disabled: noServices },
					{ id: "delete", text: "Delete" },
				]}
				onItemClick={({ detail }) => {
					if (detail.id === "start") {
						void run(() => startServices(selected.services));
					} else if (detail.id === "stop") {
						void run(() => stopServices(selected.services));
					} else {
						setDialog(detail.id as "reassign" | "delete");
					}
				}}
			>
				Actions
			</ButtonDropdown>
			<Modal
				visible={dialog === "reassign"}
				onDismiss={closeReassign}
				header="Reassign to a user"
				footer={
					<ModalFooter
						onCancel={closeReassign}
						primaryLabel="Reassign"
						onPrimary={() => void onReassign()}
						loading={reassign.isPending}
						disabled={!assignee}
					/>
				}
			>
				<SpaceBetween size="l">
					<Box variant="p">
						The selected {pluralize(count, "item")} will be assigned to this
						user, and members also get access to them. Inside a selected
						project, anything assigned to someone else stays with them.
					</Box>
					<FormField label="User">
						<Select
							selectedOption={
								userOptions.find((option) => option.value === assignee) ??
								null
							}
							onChange={({ detail }) =>
								setAssignee(detail.selectedOption.value ?? "")
							}
							options={userOptions}
							placeholder="Select a user"
							filteringType="auto"
							filteringPlaceholder="Search by name or email"
							empty="No users"
						/>
					</FormField>
				</SpaceBetween>
			</Modal>
			<DialogAction
				open={dialog === "delete"}
				onOpenChange={(open) => setDialog(open ? "delete" : null)}
				title="Delete selected items"
				description={`This deletes ${pluralize(deletion.services.length, "service")}, ${pluralize(deletion.environments.length, "environment")} and ${pluralize(deletion.projects.length, "project")}, including everything inside the selected projects and environments. You can't undo this.`}
				confirmLabel="Delete"
				disabled={isBusy}
				onClick={() => run(() => deleteResources(deletion))}
			/>
		</>
	);
};
