import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import {
	countProjectServices,
	type ProjectListItem,
} from "~/components/dashboard/projects/project-actions";
import { api } from "~/utils/api";
import { notify } from "../notify";

/** Typed-confirmation delete, as consoles do for irreversible removals. */
export const DeleteProjectModal = ({
	project,
	onDismiss,
}: {
	project: ProjectListItem | null;
	onDismiss: () => void;
}) => {
	const utils = api.useUtils();
	const remove = api.project.remove.useMutation();
	const [confirmation, setConfirmation] = useState("");
	const services = project ? countProjectServices(project) : 0;

	useEffect(() => {
		if (project) setConfirmation("");
	}, [project]);

	const onDelete = async () => {
		if (!project) return;
		try {
			await remove.mutateAsync({ projectId: project.projectId });
			notify("success", { header: `Deleted project ${project.name}` });
			onDismiss();
		} catch {
			notify("error", { header: `Couldn't delete project ${project.name}` });
		} finally {
			await utils.project.all.invalidate();
		}
	};

	return (
		<Modal
			visible={!!project}
			onDismiss={onDismiss}
			header="Delete project"
			footer={
				<Box float="right">
					<SpaceBetween direction="horizontal" size="xs">
						<Button variant="link" onClick={onDismiss}>
							Cancel
						</Button>
						<Button
							variant="primary"
							loading={remove.isPending}
							disabled={services > 0 || confirmation !== "delete"}
							onClick={() => void onDelete()}
						>
							Delete
						</Button>
					</SpaceBetween>
				</Box>
			}
		>
			{services > 0 ? (
				<Alert type="warning" header="This project still has services">
					Delete its {services} {services === 1 ? "service" : "services"} first,
					then delete the project.
				</Alert>
			) : (
				<SpaceBetween size="m">
					<Box>
						Permanently delete project <b>{project?.name}</b> and its
						environments? You can't undo this.
					</Box>
					<FormField label='To confirm, type "delete".'>
						<Input
							value={confirmation}
							onChange={({ detail }) => setConfirmation(detail.value)}
							placeholder="delete"
							ariaLabel='Type "delete" to confirm'
						/>
					</FormField>
				</SpaceBetween>
			)}
		</Modal>
	);
};
