import { ChevronDown, Search } from "lucide-react";
import type { ReactNode } from "react";
import { FocusShortcutInput } from "~/components/shared/focus-shortcut-input";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { cn } from "~/lib/utils";

export type FilterOption = { value: string; label: ReactNode };

export type FilterProperty = {
	key: string;
	label: string;
	options: FilterOption[];
	multiple?: boolean;
	value: string[];
	onChange: (value: string[]) => void;
};

const ALL = "__all__";

const summary = (property: FilterProperty) => {
	if (property.value.length === 0) return "All";
	if (property.value.length > 1) return `${property.value.length} selected`;
	return (
		property.options.find((o) => o.value === property.value[0])?.label ??
		"1 selected"
	);
};

const PropertyMenu = ({ property }: { property: FilterProperty }) => {
	const active = property.value.length > 0;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="outline"
					size="sm"
					className={cn(
						"h-8 max-w-64 gap-1 px-2.5 font-normal",
						active && "border-primary text-primary",
					)}
				>
					<span className="text-muted-foreground">{property.label}:</span>
					<span className="truncate font-medium">{summary(property)}</span>
					<ChevronDown className="size-3.5 opacity-70" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				className="max-h-80 w-60 overflow-y-auto"
			>
				<DropdownMenuLabel>{property.label}</DropdownMenuLabel>
				{property.options.length === 0 && (
					<p className="px-2 py-1.5 text-sm text-muted-foreground">
						Nothing to filter by yet.
					</p>
				)}
				{property.multiple ? (
					property.options.map((option) => (
						<DropdownMenuCheckboxItem
							key={option.value}
							checked={property.value.includes(option.value)}
							onSelect={(e) => e.preventDefault()}
							onCheckedChange={(checked) =>
								property.onChange(
									checked
										? [...property.value, option.value]
										: property.value.filter((v) => v !== option.value),
								)
							}
						>
							{option.label}
						</DropdownMenuCheckboxItem>
					))
				) : (
					<DropdownMenuRadioGroup
						value={property.value[0] ?? ALL}
						onValueChange={(value) =>
							property.onChange(value === ALL ? [] : [value])
						}
					>
						<DropdownMenuRadioItem value={ALL}>All</DropdownMenuRadioItem>
						<DropdownMenuSeparator />
						{property.options.map((option) => (
							<DropdownMenuRadioItem key={option.value} value={option.value}>
								{option.label}
							</DropdownMenuRadioItem>
						))}
					</DropdownMenuRadioGroup>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
};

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
		<div className="flex flex-wrap items-center gap-2">
			<div className="relative w-full sm:w-72">
				<Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
				<FocusShortcutInput
					value={query}
					onChange={(e) => onQueryChange(e.target.value)}
					placeholder={placeholder}
					aria-label={placeholder}
					autoComplete="off"
					className="h-8 pl-8"
				/>
			</div>
			{properties.map((property) => (
				<PropertyMenu key={property.key} property={property} />
			))}
			{isFiltered && (
				<>
					{matchCount !== undefined && totalCount !== undefined && (
						<span className="text-sm text-muted-foreground" aria-live="polite">
							{matchCount} of {totalCount} match
						</span>
					)}
					<Button
						variant="link"
						size="sm"
						className="h-8 px-1"
						onClick={onClear}
					>
						Clear filters
					</Button>
				</>
			)}
		</div>
	);
};
