import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { RhfInput } from "~/components/kit/rhf";
import {
	type SwarmServiceType,
	SwarmForm,
	useSwarmSave,
	useSwarmService,
} from "./swarm-form";

const hasStopGracePeriodSwarm = (
	value: unknown,
): value is { stopGracePeriodSwarm: number | string | null } =>
	typeof value === "object" &&
	value !== null &&
	"stopGracePeriodSwarm" in value;

interface StopGracePeriodFormProps {
	id: string;
	type: SwarmServiceType;
}

export const StopGracePeriodForm = ({ id, type }: StopGracePeriodFormProps) => {
	const { data, refetch, mutateAsync, ids } = useSwarmService(id, type);
	const { saving, error, run, errorHeader } = useSwarmSave(
		"Updated the stop grace period",
		"Couldn't update the stop grace period",
	);

	const form = useForm<{ value?: number | null }>({
		defaultValues: { value: null },
	});

	useEffect(() => {
		if (hasStopGracePeriodSwarm(data)) {
			const value = data.stopGracePeriodSwarm;
			form.reset({
				value: value === null || value === undefined ? null : Number(value),
			});
		}
	}, [data, form]);

	const onSubmit = form.handleSubmit((formData) =>
		run(async () => {
			await mutateAsync({
				...ids,
				// An empty field clears the setting, which the API takes as null.
				stopGracePeriodSwarm: formData.value ?? null,
			});
			refetch();
		}),
	);

	return (
		<SwarmForm
			onSubmit={() => void onSubmit()}
			onClear={() => form.reset({ value: null })}
			saving={saving}
			error={error}
			errorHeader={errorHeader}
			submitLabel="Save stop grace period"
		>
			<RhfInput
				control={form.control}
				name="value"
				label="Stop grace period (nanoseconds)"
				description="Time to wait before forcefully killing the container."
				constraintText="Examples: 30000000000 (30s), 120000000000 (2m)."
				type="number"
				placeholder="30000000000"
			/>
		</SwarmForm>
	);
};
