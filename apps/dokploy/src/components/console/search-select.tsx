import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "~/components/ui/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "~/components/ui/command";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "~/components/ui/popover";
import { cn } from "~/lib/utils";

export type SearchOption = { value: string; label: string; hint?: string };

/** A select with a search box, for long lists such as repositories. */
export const SearchSelect = ({
	id,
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
	id?: string;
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
	const [open, setOpen] = useState(false);
	const selected = options.find((option) => option.value === value);
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					type="button"
					id={id}
					variant="outline"
					role="combobox"
					aria-expanded={open}
					aria-invalid={invalid}
					disabled={disabled || loading}
					className={cn(
						"w-full justify-between font-normal",
						!selected && "text-muted-foreground",
					)}
				>
					<span className="truncate">
						{loading ? "Loading…" : (selected?.label ?? placeholder)}
					</span>
					{loading ? (
						<Loader2 className="animate-spin" />
					) : (
						<ChevronsUpDown className="opacity-50" />
					)}
				</Button>
			</PopoverTrigger>
			<PopoverContent
				align="start"
				className="w-(--radix-popover-trigger-width) p-0"
			>
				<Command>
					<CommandInput placeholder={searchPlaceholder} />
					<CommandList>
						<CommandEmpty>{emptyText}</CommandEmpty>
						<CommandGroup>
							{options.map((option) => (
								<CommandItem
									key={option.value}
									value={`${option.label} ${option.hint ?? ""}`}
									onSelect={() => {
										onChange(option.value);
										setOpen(false);
									}}
								>
									<Check
										className={cn(
											"size-4",
											option.value === value ? "opacity-100" : "opacity-0",
										)}
									/>
									<span className="truncate">{option.label}</span>
									{option.hint && (
										<span className="ml-auto truncate text-xs text-muted-foreground">
											{option.hint}
										</span>
									)}
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
};
