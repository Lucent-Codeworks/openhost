import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { RhfInput } from "~/components/kit/rhf";
import {
	type SwarmServiceType,
	SwarmForm,
	useSwarmSave,
	useSwarmService,
} from "./swarm-form";

const PreferenceSchema = z.object({
	SpreadDescriptor: z.string(),
});

const PlatformSchema = z.object({
	Architecture: z.string(),
	OS: z.string(),
});

export const placementFormSchema = z.object({
	Constraints: z.array(z.string()).optional(),
	Preferences: z.array(PreferenceSchema).optional(),
	MaxReplicas: z.coerce.number().optional(),
	Platforms: z.array(PlatformSchema).optional(),
});

interface PlacementFormProps {
	id: string;
	type: SwarmServiceType;
}

type Platform = { Architecture: string; OS: string };

export const PlacementForm = ({ id, type }: PlacementFormProps) => {
	const { data, refetch, mutateAsync, ids } = useSwarmService(id, type);
	const { saving, error, run, errorHeader } = useSwarmSave(
		"Updated the placement",
		"Couldn't update the placement",
	);

	const form = useForm<any>({
		resolver: zodResolver(placementFormSchema),
		defaultValues: {
			Constraints: [],
			Preferences: [],
			MaxReplicas: undefined,
			Platforms: [],
		},
	});

	const constraints: string[] = form.watch("Constraints") || [];
	const preferences: { SpreadDescriptor: string }[] =
		form.watch("Preferences") || [];
	const platforms: Platform[] = form.watch("Platforms") || [];

	useEffect(() => {
		if (data?.placementSwarm) {
			const placement = data.placementSwarm;
			form.reset({
				Constraints: placement.Constraints || [],
				Preferences:
					placement.Preferences?.map((p: any) => ({
						SpreadDescriptor: p.Spread?.SpreadDescriptor || "",
					})) || [],
				MaxReplicas: placement.MaxReplicas,
				Platforms: placement.Platforms || [],
			});
		}
	}, [data, form]);

	const onSubmit = form.handleSubmit((formData) =>
		run(async () => {
			const values = formData as z.infer<typeof placementFormSchema>;
			const hasAnyValue =
				(values.Constraints && values.Constraints.length > 0) ||
				(values.Preferences && values.Preferences.length > 0) ||
				(values.Platforms && values.Platforms.length > 0) ||
				values.MaxReplicas !== undefined;

			await mutateAsync({
				...ids,
				placementSwarm: hasAnyValue
					? {
							...values,
							Preferences: values.Preferences?.map((p) => ({
								Spread: { SpreadDescriptor: p.SpreadDescriptor },
							})),
						}
					: null,
			});
			refetch();
		}),
	);

	const setConstraint = (index: number, value: string) =>
		form.setValue(
			"Constraints",
			constraints.map((c, i) => (i === index ? value : c)),
		);
	const setPreference = (index: number, value: string) =>
		form.setValue(
			"Preferences",
			preferences.map((p, i) =>
				i === index ? { SpreadDescriptor: value } : p,
			),
		);
	const setPlatform = (index: number, key: keyof Platform, value: string) =>
		form.setValue(
			"Platforms",
			platforms.map((p, i) => (i === index ? { ...p, [key]: value } : p)),
		);

	return (
		<SwarmForm
			onSubmit={() => void onSubmit()}
			onClear={() =>
				form.reset({
					Constraints: [],
					Preferences: [],
					MaxReplicas: undefined,
					Platforms: [],
				})
			}
			saving={saving}
			error={error}
			errorHeader={errorHeader}
			submitLabel="Save placement"
		>
			<FormField
				label="Constraints"
				description='Placement constraints, for example "node.role==manager".'
				stretch
			>
				<AttributeEditor
					items={constraints}
					addButtonText="Add constraint"
					removeButtonText="Remove"
					empty="No constraints."
					onAddButtonClick={() =>
						form.setValue("Constraints", [...constraints, ""])
					}
					onRemoveButtonClick={({ detail }) =>
						form.setValue(
							"Constraints",
							constraints.filter((_, i) => i !== detail.itemIndex),
						)
					}
					definition={[
						{
							label: "Constraint",
							control: (item, index) => (
								<Input
									value={item}
									onChange={({ detail }) => setConstraint(index, detail.value)}
									placeholder="node.role==manager"
								/>
							),
						},
					]}
				/>
			</FormField>
			<FormField
				label="Preferences"
				description='Spread preferences for task distribution, for example "node.labels.region".'
				stretch
			>
				<AttributeEditor
					items={preferences}
					addButtonText="Add preference"
					removeButtonText="Remove"
					empty="No preferences."
					onAddButtonClick={() =>
						form.setValue("Preferences", [
							...preferences,
							{ SpreadDescriptor: "" },
						])
					}
					onRemoveButtonClick={({ detail }) =>
						form.setValue(
							"Preferences",
							preferences.filter((_, i) => i !== detail.itemIndex),
						)
					}
					definition={[
						{
							label: "Spread descriptor",
							control: (item, index) => (
								<Input
									value={item.SpreadDescriptor}
									onChange={({ detail }) => setPreference(index, detail.value)}
									placeholder="node.labels.region"
								/>
							),
						},
					]}
				/>
			</FormField>
			<RhfInput
				control={form.control}
				name="MaxReplicas"
				label="Max replicas"
				description="Maximum number of replicas per node."
				type="number"
				placeholder="10"
			/>
			<FormField
				label="Platforms"
				description="Target platforms for task scheduling."
				stretch
			>
				<AttributeEditor
					items={platforms}
					addButtonText="Add platform"
					removeButtonText="Remove"
					empty="No platforms."
					onAddButtonClick={() =>
						form.setValue("Platforms", [
							...platforms,
							{ Architecture: "", OS: "" },
						])
					}
					onRemoveButtonClick={({ detail }) =>
						form.setValue(
							"Platforms",
							platforms.filter((_, i) => i !== detail.itemIndex),
						)
					}
					definition={[
						{
							label: "Architecture",
							control: (item, index) => (
								<Input
									value={item.Architecture}
									onChange={({ detail }) =>
										setPlatform(index, "Architecture", detail.value)
									}
									placeholder="amd64"
								/>
							),
						},
						{
							label: "OS",
							control: (item, index) => (
								<Input
									value={item.OS}
									onChange={({ detail }) =>
										setPlatform(index, "OS", detail.value)
									}
									placeholder="linux"
								/>
							),
						},
					]}
				/>
			</FormField>
		</SwarmForm>
	);
};
