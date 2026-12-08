import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Separator } from "~/components/ui/separator";
import { useSurface } from "~/lib/surface";

type Props = Omit<ComponentProps<typeof Button>, "title" | "children"> & {
	title: string;
	value: ReactNode;
	/** Classic look only: replaces the default single value badge. */
	badges?: ReactNode;
};

/** Popover trigger shared by the log filters; pass it as the child of `PopoverTrigger asChild`. */
export const FilterTrigger = ({ title, value, badges, ...props }: Props) => {
	const isConsole = useSurface() === "console";

	if (isConsole) {
		return (
			<Button
				variant="outline"
				size="sm"
				className="h-8 gap-1.5 px-2.5 font-normal"
				{...props}
			>
				<span className="text-muted-foreground">{title}:</span>
				<span className="font-medium">{value}</span>
				<ChevronDown className="size-3.5 text-muted-foreground" />
			</Button>
		);
	}

	return (
		<Button
			variant="outline"
			size="sm"
			className="h-9 bg-input text-sm placeholder-gray-400 w-full sm:w-auto"
			{...props}
		>
			{title}
			<Separator orientation="vertical" className="mx-2 h-4" />
			<div className="space-x-1 flex">
				{badges ?? (
					<Badge variant="blank" className="rounded-sm px-1 font-normal">
						{value}
					</Badge>
				)}
			</div>
		</Button>
	);
};
