import Select from "@cloudscape-design/components/select";

export type SearchOption = { value: string; label: string; hint?: string };

/** A select with a search box, for long lists such as repositories. */
export const SearchSelect = ({
	value,
	onChange,
	options,
	placeholder,
	searchPlaceholder,
	emptyText,
	loading,
	disabled,
	invalid,
}: {
	value: string;
	onChange: (value: string) => void;
	options: SearchOption[];
	placeholder: string;
	searchPlaceholder: string;
	emptyText: string;
	loading?: boolean;
	disabled?: boolean;
	invalid?: boolean;
}) => {
	const items = options.map((o) => ({
		value: o.value,
		label: o.label,
		description: o.hint,
	}));
	return (
		<Select
			selectedOption={items.find((o) => o.value === value) ?? null}
			onChange={({ detail }) => onChange(detail.selectedOption.value ?? "")}
			options={items}
			placeholder={placeholder}
			filteringType="auto"
			filteringPlaceholder={searchPlaceholder}
			empty={emptyText}
			statusType={loading ? "loading" : "finished"}
			loadingText="Loading"
			disabled={disabled}
			invalid={invalid}
		/>
	);
};
