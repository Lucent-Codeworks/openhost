import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";
import { cn } from "~/lib/utils";

export type Choice<V extends string> = {
	value: V;
	label: string;
	description?: ReactNode;
	icon?: LucideIcon;
	disabled?: boolean;
};

/** A radio group drawn as cards, for choices that need a line of explanation. */
export function ChoiceTiles<V extends string>({
	value,
	onChange,
	choices,
	ariaLabel,
	columns = 2,
}: {
	value: V;
	onChange: (value: V) => void;
	choices: Choice<V>[];
	ariaLabel: string;
	columns?: 2 | 3;
}) {
	return (
		<RadioGroup
			value={value}
			onValueChange={(next) => onChange(next as V)}
			aria-label={ariaLabel}
			className={cn(
				"grid gap-2 sm:grid-cols-2",
				columns === 3 && "lg:grid-cols-3",
			)}
		>
			{choices.map((choice) => {
				const id = `choice-${ariaLabel}-${choice.value}`.replace(/\s+/g, "-");
				const Icon = choice.icon;
				return (
					<label
						key={choice.value}
						htmlFor={id}
						className={cn(
							"flex cursor-pointer items-start gap-3 rounded-md border bg-card p-3 text-sm transition-colors hover:bg-muted/40",
							value === choice.value &&
								"border-primary bg-accent hover:bg-accent",
							choice.disabled && "cursor-not-allowed opacity-50",
						)}
					>
						<RadioGroupItem
							id={id}
							value={choice.value}
							disabled={choice.disabled}
							className="mt-0.5"
						/>
						<span className="flex min-w-0 flex-col gap-0.5">
							<span className="flex items-center gap-2 font-semibold">
								{Icon && <Icon aria-hidden className="size-4" />}
								{choice.label}
							</span>
							{choice.description && (
								<span className="text-muted-foreground">
									{choice.description}
								</span>
							)}
						</span>
					</label>
				);
			})}
		</RadioGroup>
	);
}
