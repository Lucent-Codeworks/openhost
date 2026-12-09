import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import { normalizeSwarmHealthCheck } from "@dokploy/server/utils/docker/health-check";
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

const optionalNumber = z
	.union([z.string(), z.number()])
	.transform((val) => (val === "" ? undefined : Number(val)))
	.optional();

export const healthCheckFormSchema = z.object({
	Test: z.array(z.string()).optional(),
	Interval: optionalNumber,
	Timeout: optionalNumber,
	StartPeriod: optionalNumber,
	Retries: optionalNumber,
});

interface HealthCheckFormProps {
	id: string;
	type: SwarmServiceType;
}

const EMPTY = {
	Test: [],
	Interval: undefined,
	Timeout: undefined,
	StartPeriod: undefined,
	Retries: undefined,
};

export const HealthCheckForm = ({ id, type }: HealthCheckFormProps) => {
	const { data, refetch, mutateAsync, ids } = useSwarmService(id, type);
	const { saving, error, run, errorHeader } = useSwarmSave(
		"Updated the health check",
		"Couldn't update the health check",
	);

	const form = useForm<any>({
		resolver: zodResolver(healthCheckFormSchema),
		defaultValues: EMPTY,
	});

	const testCommands: string[] = form.watch("Test") || [];

	useEffect(() => {
		if (data?.healthCheckSwarm) {
			const hc = data.healthCheckSwarm;
			form.reset({
				Test: hc.Test || [],
				Interval: hc.Interval,
				Timeout: hc.Timeout,
				StartPeriod: hc.StartPeriod,
				Retries: hc.Retries,
			});
		}
	}, [data, form]);

	const onSubmit = form.handleSubmit((formData) =>
		run(async () => {
			const normalizedHealthCheck = normalizeSwarmHealthCheck(
				formData as z.infer<typeof healthCheckFormSchema>,
			);
			await mutateAsync({
				...ids,
				healthCheckSwarm: normalizedHealthCheck ?? null,
			});
			refetch();
		}),
	);

	const setTest = (next: string[]) => form.setValue("Test", next);

	return (
		<SwarmForm
			onSubmit={() => void onSubmit()}
			onClear={() => form.reset(EMPTY)}
			saving={saving}
			error={error}
			errorHeader={errorHeader}
			submitLabel="Save health check"
		>
			<FormField
				label="Test command"
				description='Add one array item per row, paste a JSON array into one row, or enter a single shell command. Example: ["CMD-SHELL", "curl -f http://localhost:3000/health"]'
				stretch
			>
				<AttributeEditor
					items={testCommands}
					addButtonText="Add command item"
					removeButtonText="Remove"
					empty="No test command."
					onAddButtonClick={() => setTest([...testCommands, ""])}
					onRemoveButtonClick={({ detail }) =>
						setTest(testCommands.filter((_, i) => i !== detail.itemIndex))
					}
					definition={[
						{
							control: (cmd, index) => (
								<Input
									value={cmd}
									onChange={({ detail }) =>
										setTest(
											testCommands.map((c, i) =>
												i === index ? detail.value : c,
											),
										)
									}
									placeholder={
										index === 0
											? "CMD-SHELL"
											: "curl -f http://localhost:3000/health"
									}
									ariaLabel={`Command item ${index + 1}`}
								/>
							),
						},
					]}
				/>
			</FormField>
			<ColumnLayout columns={2}>
				<RhfInput
					control={form.control}
					name="Interval"
					label="Interval (nanoseconds)"
					description="Time between health checks, e.g. 10000000000 for 10 seconds."
					type="number"
					placeholder="10000000000"
				/>
				<RhfInput
					control={form.control}
					name="Timeout"
					label="Timeout (nanoseconds)"
					description="Maximum time to wait for a health check response."
					type="number"
					placeholder="10000000000"
				/>
				<RhfInput
					control={form.control}
					name="StartPeriod"
					label="Start period (nanoseconds)"
					description="Initial grace period before health checks begin."
					type="number"
					placeholder="10000000000"
				/>
				<RhfInput
					control={form.control}
					name="Retries"
					label="Retries"
					description="Consecutive failures needed to consider the container unhealthy."
					type="number"
					placeholder="3"
				/>
			</ColumnLayout>
		</SwarmForm>
	);
};
