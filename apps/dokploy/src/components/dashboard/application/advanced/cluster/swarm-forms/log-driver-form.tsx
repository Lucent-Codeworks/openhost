import FormField from "@cloudscape-design/components/form-field";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { RhfSelect } from "~/components/kit/rhf";
import { KeyValueEditor } from "./key-value-editor";
import {
	type SwarmServiceType,
	SwarmForm,
	useSwarmSave,
	useSwarmService,
} from "./swarm-form";

const LOG_DRIVERS = [
	"json-file",
	"local",
	"none",
	"syslog",
	"journald",
	"gelf",
	"fluentd",
	"awslogs",
	"splunk",
];

export const logDriverFormSchema = z.object({
	Name: z.string().optional(),
	Options: z
		.array(
			z.object({
				key: z.string(),
				value: z.string(),
			}),
		)
		.optional(),
});

interface LogDriverFormProps {
	id: string;
	type: SwarmServiceType;
}

export const LogDriverForm = ({ id, type }: LogDriverFormProps) => {
	const { data, refetch, mutateAsync, ids } = useSwarmService(id, type);
	const { saving, error, run, errorHeader } = useSwarmSave(
		"Updated the log driver",
		"Couldn't update the log driver",
	);

	const form = useForm<z.infer<typeof logDriverFormSchema>>({
		resolver: zodResolver(logDriverFormSchema),
		defaultValues: { Name: undefined, Options: [] },
	});

	useEffect(() => {
		if (data?.logDriverSwarm) {
			const ld = data.logDriverSwarm;
			form.reset({
				Name: ld.Name,
				Options: Object.entries(ld.Options ?? {}).map(([key, value]) => ({
					key,
					value,
				})),
			});
		}
	}, [data, form]);

	const onSubmit = form.handleSubmit((formData) =>
		run(async () => {
			const options =
				formData.Options?.reduce(
					(acc, { key, value }) => {
						if (key && value) {
							acc[key] = value;
						}
						return acc;
					},
					{} as Record<string, string>,
				) ?? {};
			const logDriverSwarm = formData.Name
				? {
						Name: formData.Name,
						...(Object.keys(options).length > 0 && { Options: options }),
					}
				: null;
			await mutateAsync({ ...ids, logDriverSwarm });
			refetch();
		}),
	);

	return (
		<SwarmForm
			onSubmit={() => void onSubmit()}
			onClear={() => form.reset({ Name: undefined, Options: [] })}
			saving={saving}
			error={error}
			errorHeader={errorHeader}
			submitLabel="Save log driver"
		>
			<RhfSelect
				control={form.control}
				name="Name"
				label="Driver"
				description="Log driver for the service's containers. Leave empty to use the Docker daemon default."
				options={LOG_DRIVERS.map((driver) => ({
					value: driver,
					label: driver,
				}))}
				placeholder="Docker daemon default"
			/>
			<FormField
				label="Options"
				description="Driver options, such as max-size=10m and max-file=3 to rotate json-file logs."
				stretch
			>
				<KeyValueEditor
					control={form.control}
					name="Options"
					addButtonText="Add option"
					empty="No options."
					keyPlaceholder="max-size"
					valuePlaceholder="10m"
				/>
			</FormField>
		</SwarmForm>
	);
};
