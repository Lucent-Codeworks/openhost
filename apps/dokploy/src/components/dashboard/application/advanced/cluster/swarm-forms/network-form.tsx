import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { RhfInput } from "~/components/kit/rhf";
import { KeyValueEditor } from "./key-value-editor";
import {
	type SwarmServiceType,
	SwarmForm,
	useSwarmSave,
	useSwarmService,
} from "./swarm-form";

const driverOptEntrySchema = z.object({
	key: z.string(),
	value: z.string(),
});

export const networkFormSchema = z.object({
	networks: z
		.array(
			z.object({
				Target: z.string().optional(),
				Aliases: z.string().optional(),
				DriverOptsEntries: z.array(driverOptEntrySchema).optional(),
			}),
		)
		.optional(),
});

interface NetworkFormProps {
	id: string;
	type: SwarmServiceType;
}

export const NetworkForm = ({ id, type }: NetworkFormProps) => {
	const { data, refetch, mutateAsync, ids } = useSwarmService(id, type);
	const { saving, error, run, errorHeader } = useSwarmSave(
		"Updated the network configuration",
		"Couldn't update the network configuration",
	);

	const form = useForm<z.infer<typeof networkFormSchema>>({
		resolver: zodResolver(networkFormSchema),
		defaultValues: {
			networks: [],
		},
	});

	const { fields, append, remove } = useFieldArray({
		control: form.control,
		name: "networks",
	});

	useEffect(() => {
		if (data?.networkSwarm && Array.isArray(data.networkSwarm)) {
			const networkEntries = data.networkSwarm.map((network) => ({
				Target: network.Target || "",
				Aliases: network.Aliases?.join(", ") || "",
				DriverOptsEntries: network.DriverOpts
					? Object.entries(network.DriverOpts).map(([key, value]) => ({
							key,
							value: value ?? "",
						}))
					: [],
			}));
			form.reset({ networks: networkEntries });
		}
	}, [data, form]);

	const onSubmit = form.handleSubmit((formData) =>
		run(async () => {
			const networksArray =
				formData.networks
					?.filter((network) => network.Target)
					.map((network) => {
						const entries = (network.DriverOptsEntries ?? []).filter(
							(e) => e.key.trim() !== "",
						);
						const driverOpts =
							entries.length > 0
								? Object.fromEntries(
										entries.map((e) => [e.key.trim(), e.value]),
									)
								: undefined;
						return {
							Target: network.Target,
							Aliases: network.Aliases
								? network.Aliases.split(",").map((alias) => alias.trim())
								: undefined,
							DriverOpts: driverOpts,
						};
					}) || [];

			await mutateAsync({
				...ids,
				networkSwarm: networksArray.length > 0 ? networksArray : null,
			});
			refetch();
		}),
	);

	return (
		<SwarmForm
			onSubmit={() => void onSubmit()}
			onClear={() => form.reset({ networks: [] })}
			saving={saving}
			error={error}
			errorHeader={errorHeader}
			submitLabel="Save networks"
		>
			<FormField
				label="Networks"
				description="Networks the service is attached to."
				stretch
			>
				<SpaceBetween size="s">
					{fields.length === 0 && (
						<Box color="text-body-secondary">No networks.</Box>
					)}
					{fields.map((field, index) => (
						<Container
							key={field.id}
							header={
								<Header
									variant="h3"
									actions={
										<Button formAction="none" onClick={() => remove(index)}>
											Remove network
										</Button>
									}
								>
									{`Network ${index + 1}`}
								</Header>
							}
						>
							<SpaceBetween size="m">
								<RhfInput
									control={form.control}
									name={`networks.${index}.Target`}
									label="Network name"
									description="The name of the network to attach to."
									placeholder="my-network"
								/>
								<RhfInput
									control={form.control}
									name={`networks.${index}.Aliases`}
									label="Aliases"
									optional
									description="Comma-separated list of network aliases."
									placeholder="alias1, alias2, alias3"
								/>
								<FormField
									label="Driver options"
									description="For example com.docker.network.driver.mtu or com.docker.network.driver.host_binding."
									stretch
								>
									<KeyValueEditor
										control={form.control}
										name={`networks.${index}.DriverOptsEntries`}
										addButtonText="Add driver option"
										empty="No driver options."
										keyPlaceholder="com.docker.network.driver.mtu"
										valuePlaceholder="1500"
									/>
								</FormField>
							</SpaceBetween>
						</Container>
					))}
					<Button
						formAction="none"
						iconName="add-plus"
						onClick={() =>
							append({ Target: "", Aliases: "", DriverOptsEntries: [] })
						}
					>
						Add network
					</Button>
				</SpaceBetween>
			</FormField>
		</SwarmForm>
	);
};
