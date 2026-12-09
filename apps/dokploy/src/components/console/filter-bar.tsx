import Button from "@cloudscape-design/components/button";
import Multiselect from "@cloudscape-design/components/multiselect";
import Select from "@cloudscape-design/components/select";
import TextFilter from "@cloudscape-design/components/text-filter";

export type FilterOption = { value: string; label: string };

export type FilterProperty = {
	key: string;
	label: string;
	options: FilterOption[];
	multiple?: boolean;
	value: string[];
	onChange: (value: string[]) => void;
};

const ALL = "__all__";

const PropertyFilter = ({ property }: { property: FilterProperty }) => {
	if (property.multiple) {
		return (
			<Multiselect
				selectedOptions={property.options.filter((o) =>
					property.value.includes(o.value),
				)}
				onChange={({ detail }) =>
					property.onChange(
						detail.selectedOptions.flatMap((o) => (o.value ? [o.value] : [])),
					)
				}
				options={property.options}
				placeholder={`${property.label}: All`}
				hideTokens
				inlineTokens
				ariaLabel={property.label}
			/>
		);
	}
	const all = { value: ALL, label: `${property.label}: All` };
	const selected =
		property.options.find((o) => o.value === property.value[0]) ?? all;
	return (
		<Select
			selectedOption={
				selected === all
					? all
					: { ...selected, label: `${property.label}: ${selected.label}` }
			}
			onChange={({ detail }) => {
				const value = detail.selectedOption.value;
				property.onChange(!value || value === ALL ? [] : [value]);
			}}
			options={[all, ...property.options]}
			ariaLabel={property.label}
		/>
	);
};

/** A free-text filter plus one dropdown per filterable property. */
export const FilterBar = ({
	query,
	onQueryChange,
	placeholder,
	properties = [],
	matchCount,
	totalCount,
	onClear,
}: {
	query: string;
	onQueryChange: (query: string) => void;
	placeholder: string;
	properties?: FilterProperty[];
	matchCount?: number;
	totalCount?: number;
	onClear: () => void;
}) => {
	const isFiltered = query !== "" || properties.some((p) => p.value.length > 0);
	return (
		<div className="flex flex-wrap items-start gap-2">
			<div className="min-w-60 flex-1">
				<TextFilter
					filteringText={query}
					onChange={({ detail }) => onQueryChange(detail.filteringText)}
					filteringPlaceholder={placeholder}
					filteringAriaLabel={placeholder}
					countText={
						isFiltered && matchCount !== undefined
							? `${matchCount}${totalCount !== undefined ? ` of ${totalCount}` : ""} match`
							: undefined
					}
				/>
			</div>
			{properties.map((property) => (
				<div key={property.key} className="min-w-44">
					<PropertyFilter property={property} />
				</div>
			))}
			{isFiltered && properties.length > 0 && (
				<Button variant="link" onClick={onClear}>
					Clear filters
				</Button>
			)}
		</div>
	);
};
