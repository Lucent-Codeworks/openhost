import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import Input from "@cloudscape-design/components/input";
import {
	type ArrayPath,
	type Control,
	Controller,
	type FieldPath,
	type FieldValues,
	useFieldArray,
} from "react-hook-form";

/** Edits a react-hook-form array of `{ key, value }` rows. */
export const KeyValueEditor = <T extends FieldValues>({
	control,
	name,
	addButtonText,
	empty,
	keyPlaceholder,
	valuePlaceholder,
	keyLabel = "Key",
	valueLabel = "Value",
}: {
	control: Control<T>;
	name: ArrayPath<T>;
	addButtonText: string;
	empty: string;
	keyPlaceholder?: string;
	valuePlaceholder?: string;
	keyLabel?: string;
	valueLabel?: string;
}) => {
	const { fields, append, remove } = useFieldArray({ control, name });
	const cell = (index: number, part: "key" | "value", placeholder?: string) => (
		<Controller
			control={control}
			name={`${name}.${index}.${part}` as FieldPath<T>}
			render={({ field }) => (
				<Input
					value={field.value ?? ""}
					onChange={({ detail }) => field.onChange(detail.value)}
					onBlur={field.onBlur}
					placeholder={placeholder}
					ariaLabel={`${part === "key" ? keyLabel : valueLabel} ${index + 1}`}
				/>
			)}
		/>
	);
	return (
		<AttributeEditor
			items={fields}
			addButtonText={addButtonText}
			removeButtonText="Remove"
			empty={empty}
			onAddButtonClick={() => append({ key: "", value: "" } as never)}
			onRemoveButtonClick={({ detail }) => remove(detail.itemIndex)}
			definition={[
				{
					label: keyLabel,
					control: (_, index) => cell(index, "key", keyPlaceholder),
				},
				{
					label: valueLabel,
					control: (_, index) => cell(index, "value", valuePlaceholder),
				},
			]}
		/>
	);
};
