import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Multiselect from "@cloudscape-design/components/multiselect";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { AddProjectSchema } from "~/components/dashboard/projects/handle-project";
import { api } from "~/utils/api";
import { notify } from "../notify";

type Values = z.input<typeof AddProjectSchema>;

export const ProjectFormModal = ({
	projectId,
	visible,
	onDismiss,
}: {
	/** Edits this project; creates a new one when omitted. */
	projectId?: string;
	visible: boolean;
	onDismiss: () => void;
}) => {
	const utils = api.useUtils();
	const navigate = useNavigate();
	const isEdit = !!projectId;
	const create = api.project.create.useMutation();
	const update = api.project.update.useMutation();
	const assignTags = api.tag.bulkAssign.useMutation();
	const { data: project } = api.project.one.useQuery(
		{ projectId: projectId ?? "" },
		{ enabled: isEdit && visible },
	);
	const { data: tags = [] } = api.tag.all.useQuery(undefined, {
		enabled: visible,
	});
	const [tagIds, setTagIds] = useState<string[]>([]);

	const form = useForm<Values>({
		defaultValues: { name: "", description: "" },
		resolver: standardSchemaResolver(AddProjectSchema),
	});

	useEffect(() => {
		if (!visible) return;
		form.reset({
			name: project?.name ?? "",
			description: project?.description ?? "",
		});
		setTagIds(project?.projectTags.map((pt) => pt.tagId) ?? []);
	}, [visible, project, form]);

	const mutationError = (isEdit ? update : create).error;

	const onSubmit = form.handleSubmit(async (values) => {
		const parsed = AddProjectSchema.parse(values);
		try {
			const result = isEdit
				? await update.mutateAsync({ ...parsed, projectId })
				: await create.mutateAsync(parsed);
			const savedId =
				projectId ??
				(result && "project" in result ? result.project.projectId : undefined);
			if (savedId) {
				await assignTags.mutateAsync({ projectId: savedId, tagIds }).catch(() =>
					notify("warning", {
						header: "Saved the project, but couldn't assign its tags",
					}),
				);
			}
			await utils.project.all.invalidate();
			if (isEdit) await utils.project.one.invalidate({ projectId });
			notify("success", {
				header: isEdit
					? `Updated project ${parsed.name}`
					: `Created project ${parsed.name}`,
				keepOnNavigate: !isEdit,
			});
			onDismiss();
			const environmentId =
				result && "environment" in result
					? result.environment.environmentId
					: undefined;
			if (!isEdit && savedId && environmentId) {
				await navigate({
					to: "/dashboard/project/$projectId/environment/$environmentId",
					params: { projectId: savedId, environmentId },
				});
			}
		} catch {
			// The mutation error is shown in the modal.
		}
	});

	const tagOptions = tags.map((tag) => ({ value: tag.tagId, label: tag.name }));

	return (
		<Modal
			visible={visible}
			onDismiss={onDismiss}
			header={isEdit ? "Edit project" : "Create project"}
			footer={
				<Box float="right">
					<SpaceBetween direction="horizontal" size="xs">
						<Button variant="link" onClick={onDismiss}>
							Cancel
						</Button>
						<Button
							variant="primary"
							loading={form.formState.isSubmitting}
							onClick={() => void onSubmit()}
						>
							{isEdit ? "Save changes" : "Create project"}
						</Button>
					</SpaceBetween>
				</Box>
			}
		>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void onSubmit();
				}}
			>
				<SpaceBetween size="l">
					{mutationError && (
						<Alert type="error" header="Couldn't save the project">
							{mutationError.message}
						</Alert>
					)}
					<Controller
						control={form.control}
						name="name"
						render={({ field, fieldState }) => (
							<FormField
								label="Name"
								constraintText="Letters, numbers, spaces, hyphens and underscores. Can't start with a number."
								errorText={fieldState.error?.message}
							>
								<Input
									value={field.value}
									onChange={({ detail }) => field.onChange(detail.value)}
									onBlur={field.onBlur}
									placeholder="Vandelay Industries"
									autoFocus
								/>
							</FormField>
						)}
					/>
					<Controller
						control={form.control}
						name="description"
						render={({ field }) => (
							<FormField
								label={
									<span>
										Description <i>- optional</i>
									</span>
								}
							>
								<Textarea
									value={field.value ?? ""}
									onChange={({ detail }) => field.onChange(detail.value)}
									rows={3}
								/>
							</FormField>
						)}
					/>
					<FormField
						label={
							<span>
								Tags <i>- optional</i>
							</span>
						}
						description="Tags help you filter the project list."
					>
						<Multiselect
							selectedOptions={tagOptions.filter((o) =>
								tagIds.includes(o.value),
							)}
							onChange={({ detail }) =>
								setTagIds(
									detail.selectedOptions.flatMap((o) =>
										o.value ? [o.value] : [],
									),
								)
							}
							options={tagOptions}
							placeholder="Choose tags"
							filteringType="auto"
							empty="No tags yet. Create them in Settings → Tags."
						/>
					</FormField>
				</SpaceBetween>
			</form>
		</Modal>
	);
};
