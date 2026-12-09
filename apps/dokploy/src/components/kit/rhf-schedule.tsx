import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	type Control,
	Controller,
	type FieldPath,
	type FieldValues,
} from "react-hook-form";

export const commonCronExpressions = [
	{ label: "Every minute", value: "* * * * *" },
	{ label: "Every hour", value: "0 * * * *" },
	{ label: "Every day at midnight", value: "0 0 * * *" },
	{ label: "Every Sunday at midnight", value: "0 0 * * 0" },
	{ label: "Every month on the 1st at midnight", value: "0 0 1 * *" },
	{ label: "Every 15 minutes", value: "*/15 * * * *" },
	{ label: "Every weekday at midnight", value: "0 0 * * 1-5" },
	{ label: "Custom", value: "custom" },
];

const OPTIONS = commonCronExpressions.map((c) => ({
	label: c.label,
	value: c.value,
	description: c.value === "custom" ? undefined : c.value,
}));

/** A cron schedule: pick a preset or type an expression. */
export const RhfSchedule = <T extends FieldValues>({
	control,
	name,
	label = "Schedule",
}: {
	control: Control<T>;
	name: FieldPath<T>;
	label?: string;
}) => (
	<Controller
		control={control}
		name={name}
		render={({ field, fieldState }) => {
			const value = String(field.value ?? "");
			const preset =
				OPTIONS.find((o) => o.value === value) ??
				(value ? OPTIONS[OPTIONS.length - 1] : null);
			return (
				<FormField
					label={label}
					description="Pick a preset or write a cron expression."
					constraintText="minute hour day-of-month month weekday, e.g. 0 0 * * * runs daily at midnight."
					errorText={fieldState.error?.message}
				>
					<SpaceBetween size="xs">
						<Select
							selectedOption={preset ?? null}
							placeholder="Choose a preset"
							options={OPTIONS}
							onChange={({ detail }) => {
								const next = detail.selectedOption.value;
								field.onChange(next === "custom" ? "" : next);
							}}
						/>
						<Input
							value={value}
							placeholder="0 0 * * *"
							invalid={!!fieldState.error}
							onChange={({ detail }) => field.onChange(detail.value)}
							onBlur={field.onBlur}
						/>
					</SpaceBetween>
				</FormField>
			);
		}}
	/>
);
