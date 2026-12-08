import Alert from "@cloudscape-design/components/alert";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import FormField from "@cloudscape-design/components/form-field";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import {
	type Control,
	Controller,
	type FieldPath,
	type FieldValues,
} from "react-hook-form";
import { api } from "~/utils/api";

type Source = "cache" | "fetch";

/** Picks a service of a compose file, with a menu to reload the list. */
export const ComposeServiceField = <T extends FieldValues>({
	control,
	name,
	composeId,
	enabled = true,
	label = "Service",
}: {
	control: Control<T>;
	name: FieldPath<T>;
	composeId: string;
	enabled?: boolean;
	label?: string;
}) => {
	const [source, setSource] = useState<Source>("cache");
	const {
		data: services = [],
		isFetching,
		error,
		refetch,
	} = api.compose.loadServices.useQuery(
		{ composeId, type: source },
		{
			retry: false,
			refetchOnWindowFocus: false,
			enabled: !!composeId && enabled,
		},
	);

	const reload = (next: Source) => {
		if (source === next) refetch();
		else setSource(next);
	};

	return (
		<SpaceBetween size="xs">
			{error && <Alert type="warning">{error.message}</Alert>}
			<Controller
				control={control}
				name={name}
				render={({ field, fieldState }) => (
					<FormField
						label={label}
						errorText={fieldState.error?.message}
						secondaryControl={
							<ButtonDropdown
								loading={isFetching}
								items={[
									{
										id: "cache",
										text: "From the last deployment",
										description:
											"Reads the services from the last deployment or fetch.",
									},
									{
										id: "fetch",
										text: "From the repository",
										description: "Clones the repository to read the services.",
									},
								]}
								onItemClick={({ detail }) => reload(detail.id as Source)}
							>
								Reload services
							</ButtonDropdown>
						}
					>
						<Select
							selectedOption={
								field.value ? { label: field.value, value: field.value } : null
							}
							options={services.map((s) => ({ label: s, value: s }))}
							placeholder="Choose a service"
							empty="No services found"
							statusType={isFetching ? "loading" : "finished"}
							loadingText="Loading services"
							invalid={!!fieldState.error}
							onChange={({ detail }) =>
								field.onChange(detail.selectedOption.value)
							}
						/>
					</FormField>
				)}
			/>
		</SpaceBetween>
	);
};
