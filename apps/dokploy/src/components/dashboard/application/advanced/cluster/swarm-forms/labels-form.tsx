import FormField from "@cloudscape-design/components/form-field";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { KeyValueEditor } from "./key-value-editor";
import {
	type SwarmServiceType,
	SwarmForm,
	useSwarmSave,
	useSwarmService,
} from "./swarm-form";

export const labelsFormSchema = z.object({
	labels: z
		.array(
			z.object({
				key: z.string(),
				value: z.string(),
			}),
		)
		.optional(),
});

interface LabelsFormProps {
	id: string;
	type: SwarmServiceType;
}

export const LabelsForm = ({ id, type }: LabelsFormProps) => {
	const { data, refetch, mutateAsync, ids } = useSwarmService(id, type);
	const { saving, error, run, errorHeader } = useSwarmSave(
		"Updated the labels",
		"Couldn't update the labels",
	);

	const form = useForm<z.infer<typeof labelsFormSchema>>({
		resolver: zodResolver(labelsFormSchema),
		defaultValues: { labels: [] },
	});

	useEffect(() => {
		if (data?.labelsSwarm && typeof data.labelsSwarm === "object") {
			const labelEntries = Object.entries(data.labelsSwarm).map(
				([key, value]) => ({
					key,
					value: value as string,
				}),
			);
			form.reset({ labels: labelEntries });
		}
	}, [data, form]);

	const onSubmit = form.handleSubmit((formData) =>
		run(async () => {
			const labelsObject =
				formData.labels?.reduce(
					(acc, { key, value }) => {
						if (key && value) {
							acc[key] = value;
						}
						return acc;
					},
					{} as Record<string, string>,
				) || {};
			await mutateAsync({
				...ids,
				labelsSwarm: Object.keys(labelsObject).length > 0 ? labelsObject : null,
			});
			refetch();
		}),
	);

	return (
		<SwarmForm
			onSubmit={() => void onSubmit()}
			onClear={() => form.reset({ labels: [] })}
			saving={saving}
			error={error}
			errorHeader={errorHeader}
			submitLabel="Save labels"
		>
			<FormField
				label="Labels"
				description="Key-value metadata added to the service."
				stretch
			>
				<KeyValueEditor
					control={form.control}
					name="labels"
					addButtonText="Add label"
					empty="No labels."
					keyPlaceholder="com.example.app.name"
					valuePlaceholder="my-app"
				/>
			</FormField>
		</SwarmForm>
	);
};
