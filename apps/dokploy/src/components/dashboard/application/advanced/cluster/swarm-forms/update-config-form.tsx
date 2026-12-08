import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { EMPTY_ROLLOUT, RolloutFields } from "./rollout-fields";
import {
	type SwarmServiceType,
	SwarmForm,
	useSwarmSave,
	useSwarmService,
} from "./swarm-form";

export const updateConfigFormSchema = z.object({
	Parallelism: z.coerce.number().optional(),
	Delay: z.coerce.number().optional(),
	FailureAction: z.string().optional(),
	Monitor: z.coerce.number().optional(),
	MaxFailureRatio: z.coerce.number().optional(),
	Order: z.string().optional(),
});

interface UpdateConfigFormProps {
	id: string;
	type: SwarmServiceType;
}

const FAILURE_ACTIONS = [
	{ value: "pause", label: "Pause" },
	{ value: "continue", label: "Continue" },
	{ value: "rollback", label: "Rollback" },
];

export const UpdateConfigForm = ({ id, type }: UpdateConfigFormProps) => {
	const { data, refetch, mutateAsync, ids } = useSwarmService(id, type);
	const { saving, error, run, errorHeader } = useSwarmSave(
		"Updated the update config",
		"Couldn't update the update config",
	);

	const form = useForm<any>({
		resolver: zodResolver(updateConfigFormSchema),
		defaultValues: EMPTY_ROLLOUT,
	});

	useEffect(() => {
		if (data?.updateConfigSwarm) {
			const config = data.updateConfigSwarm;
			form.reset({
				Parallelism: config.Parallelism,
				Delay: config.Delay,
				FailureAction: config.FailureAction,
				Monitor: config.Monitor,
				MaxFailureRatio: config.MaxFailureRatio,
				Order: config.Order,
			});
		}
	}, [data, form]);

	const onSubmit = form.handleSubmit((formData) =>
		run(async () => {
			const hasAnyValue = Object.values(formData).some(
				(value) => value !== undefined && value !== null && value !== "",
			);
			await mutateAsync({
				...ids,
				updateConfigSwarm: (hasAnyValue ? formData : null) as any,
			});
			refetch();
		}),
	);

	return (
		<SwarmForm
			onSubmit={() => void onSubmit()}
			onClear={() => form.reset(EMPTY_ROLLOUT)}
			saving={saving}
			error={error}
			errorHeader={errorHeader}
			submitLabel="Save update config"
		>
			<RolloutFields
				control={form.control}
				noun="update"
				failureActions={FAILURE_ACTIONS}
			/>
		</SwarmForm>
	);
};
