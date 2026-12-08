import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import {
	type Control,
	Controller,
	type FieldPath,
	type FieldValues,
	type PathValue,
	type UseFormSetValue,
} from "react-hook-form";
import { RhfSelect } from "~/components/kit/rhf";
import { slugify } from "~/lib/slug";
import { api } from "~/utils/api";

/** The form value that means "deploy on the openhost host itself". */
export const HOST_SERVER = "dokploy";

export const toServerId = (value: string | null | undefined) =>
	!value || value === HOST_SERVER ? undefined : value;

/** Servers a new service can run on, with the host first when allowed. */
export const useServerOptions = () => {
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: webServerSettings } =
		api.settings.getWebServerSettings.useQuery();
	const { data: servers } = api.server.withSSHKey.useQuery();
	const showHost = !isCloud && !webServerSettings?.remoteServersOnly;
	return {
		hasServers: !!servers?.length,
		showHost,
		options: [
			...(showHost
				? [{ value: HOST_SERVER, label: "This server", description: "Default" }]
				: []),
			...(servers ?? []).map((server) => ({
				value: server.serverId,
				label: server.name,
				description: server.ipAddress,
			})),
		],
	};
};

/**
 * Where a new service runs. Hidden when there are no remote servers, since
 * the host is then the only choice.
 */
export const ServerField = <T extends FieldValues>({
	control,
	name,
}: {
	control: Control<T>;
	name: FieldPath<T>;
}) => {
	const { hasServers, showHost, options } = useServerOptions();
	if (!hasServers) return null;
	return (
		<RhfSelect
			control={control}
			name={name}
			label="Server"
			placeholder={showHost ? "This server" : "Choose a server"}
			options={options}
		/>
	);
};

/** The service name; typing it also fills in the app name from the project. */
export const NameField = <T extends FieldValues>({
	control,
	setValue,
	projectSlug,
	name = "name" as FieldPath<T>,
	appName = "appName" as FieldPath<T>,
	placeholder,
}: {
	control: Control<T>;
	setValue: UseFormSetValue<T>;
	projectSlug: string;
	name?: FieldPath<T>;
	appName?: FieldPath<T>;
	placeholder?: string;
}) => (
	<Controller
		control={control}
		name={name}
		render={({ field, fieldState }) => (
			<FormField label="Name" errorText={fieldState.error?.message}>
				<Input
					value={field.value ?? ""}
					placeholder={placeholder}
					onChange={({ detail }) => {
						field.onChange(detail.value);
						setValue(
							appName,
							`${projectSlug}-${slugify(detail.value.trim())}` as PathValue<
								T,
								FieldPath<T>
							>,
						);
					}}
					onBlur={field.onBlur}
					invalid={!!fieldState.error}
				/>
			</FormField>
		)}
	/>
);
