import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { RhfSelect } from "~/components/kit/rhf";
import {
	type SwarmServiceType,
	SwarmForm,
	useSwarmSave,
	useSwarmService,
} from "./swarm-form";

export const endpointSpecFormSchema = z.object({
	Mode: z.string().optional(),
});

interface EndpointSpecFormProps {
	id: string;
	type: SwarmServiceType;
}

const MODES = [
	{ value: "vip", label: "VIP (virtual IP)" },
	{ value: "dnsrr", label: "DNS round robin" },
];

export const EndpointSpecForm = ({ id, type }: EndpointSpecFormProps) => {
	const { data, refetch, mutateAsync, ids } = useSwarmService(id, type);
	const { saving, error, run, errorHeader } = useSwarmSave(
		"Updated the endpoint spec",
		"Couldn't update the endpoint spec",
	);

	const form = useForm<z.infer<typeof endpointSpecFormSchema>>({
		resolver: zodResolver(endpointSpecFormSchema),
		defaultValues: { Mode: undefined },
	});

	useEffect(() => {
		if (data?.endpointSpecSwarm) {
			form.reset({ Mode: data.endpointSpecSwarm.Mode });
		}
	}, [data, form]);

	const onSubmit = form.handleSubmit((formData) =>
		run(async () => {
			const hasAnyValue =
				formData.Mode !== undefined &&
				formData.Mode !== null &&
				formData.Mode !== "";
			await mutateAsync({
				...ids,
				endpointSpecSwarm: hasAnyValue ? formData : null,
			});
			refetch();
		}),
	);

	return (
		<SwarmForm
			onSubmit={() => void onSubmit()}
			onClear={() => form.reset({ Mode: undefined })}
			saving={saving}
			error={error}
			errorHeader={errorHeader}
			submitLabel="Save endpoint spec"
		>
			<RhfSelect
				control={form.control}
				name="Mode"
				label="Mode"
				description="How other services discover this one: a single virtual IP, or DNS entries for every task."
				options={MODES}
				placeholder="Choose an endpoint mode"
			/>
		</SwarmForm>
	);
};
