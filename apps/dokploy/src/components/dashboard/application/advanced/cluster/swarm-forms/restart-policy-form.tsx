import ColumnLayout from "@cloudscape-design/components/column-layout";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { RhfInput, RhfSelect } from "~/components/kit/rhf";
import {
	type SwarmServiceType,
	SwarmForm,
	useSwarmSave,
	useSwarmService,
} from "./swarm-form";

export const restartPolicyFormSchema = z.object({
	Condition: z.string().optional(),
	Delay: z.coerce.number().optional(),
	MaxAttempts: z.coerce.number().optional(),
	Window: z.coerce.number().optional(),
});

interface RestartPolicyFormProps {
	id: string;
	type: SwarmServiceType;
}

const CONDITIONS = [
	{ value: "none", label: "None" },
	{ value: "on-failure", label: "On failure" },
	{ value: "any", label: "Any" },
];

const EMPTY = {
	Condition: undefined,
	Delay: undefined,
	MaxAttempts: undefined,
	Window: undefined,
};

export const RestartPolicyForm = ({ id, type }: RestartPolicyFormProps) => {
	const { data, refetch, mutateAsync, ids } = useSwarmService(id, type);
	const { saving, error, run, errorHeader } = useSwarmSave(
		"Updated the restart policy",
		"Couldn't update the restart policy",
	);

	const form = useForm<any>({
		resolver: zodResolver(restartPolicyFormSchema),
		defaultValues: EMPTY,
	});

	useEffect(() => {
		if (data?.restartPolicySwarm) {
			form.reset({
				Condition: data.restartPolicySwarm.Condition,
				Delay: data.restartPolicySwarm.Delay,
				MaxAttempts: data.restartPolicySwarm.MaxAttempts,
				Window: data.restartPolicySwarm.Window,
			});
		}
	}, [data, form]);

	const onSubmit = form.handleSubmit((formData) =>
		run(async () => {
			const values = formData as z.infer<typeof restartPolicyFormSchema>;
			const hasAnyValue = Object.values(values).some(
				(value) => value !== undefined && value !== null && value !== "",
			);
			await mutateAsync({
				...ids,
				restartPolicySwarm: hasAnyValue ? values : null,
			});
			refetch();
		}),
	);

	return (
		<SwarmForm
			onSubmit={() => void onSubmit()}
			onClear={() => form.reset(EMPTY)}
			saving={saving}
			error={error}
			errorHeader={errorHeader}
			submitLabel="Save restart policy"
		>
			<RhfSelect
				control={form.control}
				name="Condition"
				label="Condition"
				description="When to restart the container."
				options={CONDITIONS}
				placeholder="Choose a restart condition"
			/>
			<ColumnLayout columns={3}>
				<RhfInput
					control={form.control}
					name="Delay"
					label="Delay (nanoseconds)"
					description="Wait between restart attempts."
					type="number"
					placeholder="10000000000"
				/>
				<RhfInput
					control={form.control}
					name="MaxAttempts"
					label="Max attempts"
					description="Maximum number of restart attempts."
					type="number"
					placeholder="3"
				/>
				<RhfInput
					control={form.control}
					name="Window"
					label="Window (nanoseconds)"
					description="Time window used to evaluate the policy."
					type="number"
					placeholder="10000000000"
				/>
			</ColumnLayout>
		</SwarmForm>
	);
};
