import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tiles from "@cloudscape-design/components/tiles";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";

export type DuplicableService = {
	id: string;
	name: string;
	type:
		| "application"
		| "compose"
		| "libsql"
		| "mariadb"
		| "mongo"
		| "mysql"
		| "postgres"
		| "redis";
};

type Target = "new-project" | "existing-environment";

interface Props {
	services: DuplicableService[];
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const DuplicateProject = ({ services, open, onOpenChange }: Props) => {
	const utils = api.useUtils();
	const navigate = useNavigate();
	const [target, setTarget] = useState<Target>("new-project");
	const [name, setName] = useState("");
	const [description, setDescription] = useState("");
	const [projectId, setProjectId] = useState("");
	const [targetEnvironmentId, setTargetEnvironmentId] = useState("");

	const { data: projects } = api.project.all.useQuery(undefined, {
		enabled: open,
	});
	const { data: environments } = api.environment.byProjectId.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);
	const duplicate = api.project.duplicate.useMutation();

	useEffect(() => {
		if (!open) return;
		setTarget("new-project");
		setName("");
		setDescription("");
		setProjectId("");
		setTargetEnvironmentId("");
		duplicate.reset();
	}, [open, duplicate.reset]);

	const toNewProject = target === "new-project";
	const ready = toNewProject ? !!name.trim() : !!targetEnvironmentId;

	const projectOptions = (projects ?? []).map((p) => ({
		value: p.projectId,
		label: p.name,
	}));
	const environmentOptions = (environments ?? []).map((e) => ({
		value: e.environmentId,
		label: e.name,
	}));

	const onDuplicate = async () => {
		if (!ready) return;
		const created = await duplicate
			.mutateAsync({
				// For an existing environment the server reads this as the target.
				sourceEnvironmentId: targetEnvironmentId,
				name,
				description,
				includeServices: true,
				selectedServices: services.map(({ id, type }) => ({ id, type })),
				duplicateInSameProject: !toNewProject,
			})
			.catch(() => null);
		if (!created) return;

		await utils.project.all.invalidate();
		if (!toNewProject) {
			await utils.environment.one.invalidate({
				environmentId: targetEnvironmentId,
			});
			await utils.environment.byProjectId.invalidate({ projectId });
		}
		notify("success", {
			header: toNewProject
				? `Project ${name} created`
				: `${services.length} ${services.length === 1 ? "service" : "services"} duplicated`,
		});
		onOpenChange(false);
		if (toNewProject) {
			navigate({
				to: "/dashboard/project/$projectId/environment/$environmentId",
				params: {
					projectId: created.projectId,
					environmentId: created.environmentId,
				},
			});
		}
	};

	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			header={
				<Header description="Copy the selected services and their settings.">
					Duplicate services
				</Header>
			}
			footer={
				<ModalFooter
					onCancel={() => onOpenChange(false)}
					primaryLabel="Duplicate"
					onPrimary={onDuplicate}
					disabled={!ready}
					loading={duplicate.isPending}
				/>
			}
		>
			<SpaceBetween size="l">
				{duplicate.isError && (
					<Alert type="error" header="Couldn't duplicate">
						{duplicate.error.message}
					</Alert>
				)}
				<FormField label="Duplicate to">
					<Tiles
						value={target}
						onChange={({ detail }) => setTarget(detail.value as Target)}
						columns={2}
						items={[
							{
								value: "new-project",
								label: "New project",
								description: "Create a project with copies of these services.",
							},
							{
								value: "existing-environment",
								label: "Existing environment",
								description: "Add copies to an environment you already have.",
							},
						]}
					/>
				</FormField>
				{toNewProject ? (
					<>
						<FormField label="Project name">
							<Input
								value={name}
								onChange={({ detail }) => setName(detail.value)}
								placeholder="My project copy"
							/>
						</FormField>
						<FormField label="Description" constraintText="Optional">
							<Input
								value={description}
								onChange={({ detail }) => setDescription(detail.value)}
							/>
						</FormField>
					</>
				) : (
					<>
						<FormField label="Project">
							<Select
								selectedOption={
									projectOptions.find((o) => o.value === projectId) ?? null
								}
								onChange={({ detail }) => {
									setProjectId(detail.selectedOption.value ?? "");
									setTargetEnvironmentId("");
								}}
								options={projectOptions}
								placeholder="Choose a project"
								filteringType="auto"
							/>
						</FormField>
						{projectId && (
							<FormField label="Environment">
								<Select
									selectedOption={
										environmentOptions.find(
											(o) => o.value === targetEnvironmentId,
										) ?? null
									}
									onChange={({ detail }) =>
										setTargetEnvironmentId(detail.selectedOption.value ?? "")
									}
									options={environmentOptions}
									placeholder="Choose an environment"
								/>
							</FormField>
						)}
					</>
				)}
				<FormField label={`Services (${services.length})`}>
					<Box variant="p">
						{services.map((s) => `${s.name} (${s.type})`).join(", ")}
					</Box>
				</FormField>
			</SpaceBetween>
		</Modal>
	);
};
