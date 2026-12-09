import FormField from "@cloudscape-design/components/form-field";
import type { Control, FieldValues, Path } from "react-hook-form";
import { Controller } from "react-hook-form";
import { z } from "zod";
import { RhfInput } from "~/components/kit/rhf";
import { CodeEditor } from "~/components/shared/code-editor";

export type MountServiceType =
	| "application"
	| "compose"
	| "libsql"
	| "mariadb"
	| "mongo"
	| "mysql"
	| "postgres"
	| "redis";

const mountPath = z.object({
	mountPath: z.string().min(1, "Mount path required"),
});

export const mountSchema = z.discriminatedUnion("type", [
	z
		.object({
			type: z.literal("bind"),
			hostPath: z.string().min(1, "Host path required"),
		})
		.merge(mountPath),
	z
		.object({
			type: z.literal("volume"),
			volumeName: z
				.string()
				.min(1, "Volume name required")
				.regex(
					/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/,
					"Use letters, numbers and ._- and start with a letter or number.",
				),
		})
		.merge(mountPath),
	z
		.object({
			type: z.literal("file"),
			filePath: z.string().min(1, "File path required"),
			content: z.string().optional(),
		})
		.merge(mountPath),
]);

export type MountValues = z.infer<typeof mountSchema>;

/** The fields for one mount type; shared by the add and edit modals. */
export const MountFields = <T extends FieldValues>({
	control,
	type,
	serviceType,
	editing,
	disabled,
}: {
	control: Control<T>;
	type: MountValues["type"];
	serviceType: MountServiceType;
	editing?: boolean;
	disabled?: boolean;
}) => (
	<>
		{type === "bind" && (
			<RhfInput
				control={control}
				name={"hostPath" as Path<T>}
				label="Host path"
				description="Must already exist on the server."
				placeholder="/srv/data"
			/>
		)}
		{type === "volume" && (
			<RhfInput
				control={control}
				name={"volumeName" as Path<T>}
				label="Volume name"
				placeholder="my-data"
			/>
		)}
		{type === "file" && (
			<>
				<Controller
					control={control}
					name={"content" as Path<T>}
					render={({ field, fieldState }) => (
						<FormField
							label="Content"
							errorText={fieldState.error?.message}
							stretch
						>
							<CodeEditor
								language="properties"
								placeholder={"NODE_ENV=production\nPORT=3000\n"}
								className="h-96 font-mono"
								value={field.value ?? ""}
								onChange={field.onChange}
								disabled={disabled}
							/>
						</FormField>
					)}
				/>
				<RhfInput
					control={control}
					name={"filePath" as Path<T>}
					label="File name"
					placeholder=".env"
					disabled={editing}
				/>
			</>
		)}
		{serviceType !== "compose" && (
			<RhfInput
				control={control}
				name={"mountPath" as Path<T>}
				label="Mount path"
				description="Where it appears inside the container."
				placeholder="/data"
				disabled={disabled}
			/>
		)}
	</>
);
