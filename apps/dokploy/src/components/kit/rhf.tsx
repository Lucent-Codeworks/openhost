import Checkbox from "@cloudscape-design/components/checkbox";
import FormField, {
	type FormFieldProps,
} from "@cloudscape-design/components/form-field";
import Input, { type InputProps } from "@cloudscape-design/components/input";
import Multiselect from "@cloudscape-design/components/multiselect";
import Select from "@cloudscape-design/components/select";
import Textarea from "@cloudscape-design/components/textarea";
import Toggle from "@cloudscape-design/components/toggle";
import type { ReactNode } from "react";
import {
	type Control,
	Controller,
	type FieldPath,
	type FieldValues,
} from "react-hook-form";

/**
 * Cloudscape controls bound to react-hook-form. Each renders a FormField with
 * the field's validation message, so a form is a list of these.
 */

type FieldProps<T extends FieldValues> = {
	control: Control<T>;
	name: FieldPath<T>;
	label?: ReactNode;
	description?: ReactNode;
	constraintText?: ReactNode;
	info?: ReactNode;
	secondaryControl?: ReactNode;
	stretch?: boolean;
	/** Adds " - optional" to the label, the Cloudscape convention. */
	optional?: boolean;
};

const labelOf = (label: ReactNode, optional?: boolean) =>
	optional ? (
		<span>
			{label} <i>- optional</i>
		</span>
	) : (
		label
	);

const fieldProps = <T extends FieldValues>(
	props: FieldProps<T>,
	errorText?: string,
): FormFieldProps => ({
	label: labelOf(props.label, props.optional),
	description: props.description,
	constraintText: props.constraintText,
	info: props.info,
	secondaryControl: props.secondaryControl,
	stretch: props.stretch,
	errorText,
});

export const RhfInput = <T extends FieldValues>({
	type,
	placeholder,
	disabled,
	readOnly,
	autoFocus,
	inputMode,
	autoComplete,
	...props
}: FieldProps<T> &
	Pick<
		InputProps,
		| "type"
		| "placeholder"
		| "disabled"
		| "readOnly"
		| "autoFocus"
		| "inputMode"
		| "autoComplete"
	>) => (
	<Controller
		control={props.control}
		name={props.name}
		render={({ field, fieldState }) => (
			<FormField {...fieldProps(props, fieldState.error?.message)}>
				<Input
					type={type}
					value={field.value == null ? "" : String(field.value)}
					onChange={({ detail }) =>
						field.onChange(
							type === "number"
								? detail.value === ""
									? undefined
									: Number(detail.value)
								: detail.value,
						)
					}
					onBlur={field.onBlur}
					placeholder={placeholder}
					autoComplete={autoComplete}
					disabled={disabled}
					readOnly={readOnly}
					autoFocus={autoFocus}
					inputMode={inputMode}
					invalid={!!fieldState.error}
				/>
			</FormField>
		)}
	/>
);

export const RhfTextarea = <T extends FieldValues>({
	rows,
	placeholder,
	disabled,
	...props
}: FieldProps<T> & {
	rows?: number;
	placeholder?: string;
	disabled?: boolean;
}) => (
	<Controller
		control={props.control}
		name={props.name}
		render={({ field, fieldState }) => (
			<FormField {...fieldProps(props, fieldState.error?.message)}>
				<Textarea
					value={field.value ?? ""}
					onChange={({ detail }) => field.onChange(detail.value)}
					onBlur={field.onBlur}
					rows={rows}
					placeholder={placeholder}
					disabled={disabled}
					invalid={!!fieldState.error}
				/>
			</FormField>
		)}
	/>
);

export type Option = { value: string; label: string; description?: string };

export const RhfSelect = <T extends FieldValues>({
	options,
	placeholder,
	disabled,
	filtering,
	empty,
	statusType,
	...props
}: FieldProps<T> & {
	options: Option[];
	placeholder?: string;
	disabled?: boolean;
	filtering?: boolean;
	empty?: ReactNode;
	statusType?: "pending" | "loading" | "finished" | "error";
}) => (
	<Controller
		control={props.control}
		name={props.name}
		render={({ field, fieldState }) => (
			<FormField {...fieldProps(props, fieldState.error?.message)}>
				<Select
					selectedOption={options.find((o) => o.value === field.value) ?? null}
					onChange={({ detail }) => field.onChange(detail.selectedOption.value)}
					onBlur={field.onBlur}
					options={options}
					placeholder={placeholder}
					disabled={disabled}
					filteringType={filtering ? "auto" : "none"}
					empty={empty}
					statusType={statusType}
					invalid={!!fieldState.error}
				/>
			</FormField>
		)}
	/>
);

export const RhfMultiselect = <T extends FieldValues>({
	options,
	placeholder,
	disabled,
	...props
}: FieldProps<T> & {
	options: Option[];
	placeholder?: string;
	disabled?: boolean;
}) => (
	<Controller
		control={props.control}
		name={props.name}
		render={({ field, fieldState }) => {
			const value: string[] = field.value ?? [];
			return (
				<FormField {...fieldProps(props, fieldState.error?.message)}>
					<Multiselect
						selectedOptions={options.filter((o) => value.includes(o.value))}
						onChange={({ detail }) =>
							field.onChange(
								detail.selectedOptions.flatMap((o) =>
									o.value ? [o.value] : [],
								),
							)
						}
						options={options}
						placeholder={placeholder}
						disabled={disabled}
						filteringType="auto"
						invalid={!!fieldState.error}
					/>
				</FormField>
			);
		}}
	/>
);

/** A boolean as a Toggle; the label sits beside the switch. */
export const RhfToggle = <T extends FieldValues>({
	disabled,
	...props
}: FieldProps<T> & { disabled?: boolean }) => (
	<Controller
		control={props.control}
		name={props.name}
		render={({ field, fieldState }) => (
			<FormField
				description={props.description}
				errorText={fieldState.error?.message}
				info={props.info}
				stretch={props.stretch}
			>
				<Toggle
					checked={!!field.value}
					onChange={({ detail }) => field.onChange(detail.checked)}
					disabled={disabled}
				>
					{props.label}
				</Toggle>
			</FormField>
		)}
	/>
);

export const RhfCheckbox = <T extends FieldValues>({
	disabled,
	...props
}: FieldProps<T> & { disabled?: boolean }) => (
	<Controller
		control={props.control}
		name={props.name}
		render={({ field, fieldState }) => (
			<FormField errorText={fieldState.error?.message} stretch={props.stretch}>
				<Checkbox
					checked={!!field.value}
					onChange={({ detail }) => field.onChange(detail.checked)}
					disabled={disabled}
					description={props.description}
				>
					{props.label}
				</Checkbox>
			</FormField>
		)}
	/>
);

/** Any custom control (code editor, tiles, …) with the standard field chrome. */
export const RhfCustom = <T extends FieldValues>({
	render,
	...props
}: FieldProps<T> & {
	render: (field: {
		value: T[FieldPath<T>];
		onChange: (value: unknown) => void;
		onBlur: () => void;
		invalid: boolean;
	}) => ReactNode;
}) => (
	<Controller
		control={props.control}
		name={props.name}
		render={({ field, fieldState }) => (
			<FormField {...fieldProps(props, fieldState.error?.message)}>
				{render({
					value: field.value,
					onChange: field.onChange,
					onBlur: field.onBlur,
					invalid: !!fieldState.error,
				})}
			</FormField>
		)}
	/>
);
