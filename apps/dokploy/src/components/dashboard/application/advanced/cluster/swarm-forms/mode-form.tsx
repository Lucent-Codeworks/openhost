import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { RhfInput, RhfSelect } from "~/components/kit/rhf";
import {
	type SwarmServiceType,
	SwarmForm,
	useSwarmSave,
	useSwarmService,
} from "./swarm-form";

interface ModeFormProps {
	id: string;
	type: SwarmServiceType;
}

const MODES = [
	{
		value: "Replicated",
		label: "Replicated",
		description: "Runs the number of replicas you choose.",
	},
	{
		value: "Global",
		label: "Global",
		description: "Runs one task on every node.",
	},
];

export const ModeForm = ({ id, type }: ModeFormProps) => {
	const { data, refetch, mutateAsync, ids } = useSwarmService(id, type);
	const { saving, error, run, errorHeader } = useSwarmSave(
		"Updated the service mode",
		"Couldn't update the service mode",
	);

	const form = useForm<any>({
		defaultValues: {
			type: undefined,
			Replicas: undefined,
		},
	});

	const modeType = form.watch("type");

	useEffect(() => {
		if (data?.modeSwarm) {
			const mode = data.modeSwarm;
			if (mode.Replicated) {
				form.reset({
					type: "Replicated",
					Replicas: mode.Replicated.Replicas,
				});
			} else if (mode.Global) {
				form.reset({
					type: "Global",
					Replicas: undefined,
				});
			}
		}
	}, [data, form]);

	const onSubmit = form.handleSubmit((formData) =>
		run(async () => {
			if (!formData.type) {
				await mutateAsync({ ...ids, modeSwarm: null });
				refetch();
				return;
			}
			const modeData =
				formData.type === "Replicated"
					? {
							Replicated: {
								Replicas:
									formData.Replicas !== undefined && formData.Replicas !== ""
										? Number(formData.Replicas)
										: undefined,
							},
						}
					: { Global: {} };
			await mutateAsync({ ...ids, modeSwarm: modeData });
			refetch();
		}),
	);

	return (
		<SwarmForm
			onSubmit={() => void onSubmit()}
			onClear={() => form.reset({ type: undefined, Replicas: undefined })}
			saving={saving}
			error={error}
			errorHeader={errorHeader}
			submitLabel="Save mode"
		>
			<RhfSelect
				control={form.control}
				name="type"
				label="Mode"
				description="Choose between a replicated or a global service."
				options={MODES}
				placeholder="Choose a mode"
			/>
			{modeType === "Replicated" && (
				<RhfInput
					control={form.control}
					name="Replicas"
					label="Replicas"
					description="Number of replicas to run."
					type="number"
					placeholder="1"
				/>
			)}
		</SwarmForm>
	);
};
