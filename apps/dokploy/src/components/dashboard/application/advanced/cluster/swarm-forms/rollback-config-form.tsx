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

export const rollbackConfigFormSchema = z.object({
	Parallelism: z.coerce.number().optional(),
	Delay: z.coerce.number().optional(),
	FailureAction: z.string().optional(),
	Monitor: z.coerce.number().optional(),
	MaxFailureRatio: z.coerce.number().optional(),
	Order: z.string().optional(),
});

interface RollbackConfigFormProps {
	id: string;
	type: SwarmServiceType;
}

const FAILURE_ACTIONS = [
	{ value: "pause", label: "Pause" },
	{ value: "continue", label: "Continue" },
];

export const RollbackConfigForm = ({ id, type }: RollbackConfigFormProps) => {
	const { data, refetch, mutateAsync, ids } = useSwarmService(id, type);
	const { saving, error, run, errorHeader } = useSwarmSave(
		"Updated the rollback config",
		"Couldn't update the rollback config",
	);

	const form = useForm<any>({
		resolver: zodResolver(rollbackConfigFormSchema),
		defaultValues: EMPTY_ROLLOUT,
	});

	useEffect(() => {
		if (data?.rollbackConfigSwarm) {
			form.reset(data.rollbackConfigSwarm);
		}
	}, [data, form]);

	const onSubmit = form.handleSubmit((formData) =>
		run(async () => {
			const hasAnyValue = Object.values(formData).some(
				(value) => value !== undefined && value !== null && value !== "",
			);
			await mutateAsync({
				...ids,
				rollbackConfigSwarm: (hasAnyValue ? formData : null) as any,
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
			submitLabel="Save rollback config"
		>
			<RolloutFields
				control={form.control}
				noun="rollback"
				failureActions={FAILURE_ACTIONS}
			/>
		</SwarmForm>
	);
};
