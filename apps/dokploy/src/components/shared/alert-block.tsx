import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useSurface } from "~/lib/surface";
import { cn } from "~/lib/utils";

interface Props extends React.ComponentPropsWithoutRef<"div"> {
	icon?: React.ReactNode;
	type?: "info" | "success" | "warning" | "error";
}

const iconMap = {
	info: {
		className: "bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400",
		icon: Info,
	},
	success: {
		className:
			"bg-green-50 dark:bg-green-950 text-green-600 dark:text-green-400",
		icon: CheckCircle2,
	},
	warning: {
		className:
			"bg-orange-50 dark:bg-orange-950 text-orange-600 dark:text-orange-400",
		icon: AlertCircle,
	},
	error: {
		className: "bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400",
		icon: AlertTriangle,
	},
};

// The console's alert: neutral body, colour only on the edge and icon.
const consoleMap = {
	info: "border-l-info",
	success: "border-l-success",
	warning: "border-l-warning",
	error: "border-l-destructive",
};

const consoleIconMap = {
	info: "text-info",
	success: "text-success",
	warning: "text-warning",
	error: "text-destructive",
};

export function AlertBlock({
	type = "info",
	icon,
	children,
	className,
	...props
}: Props) {
	const { className: iconClassName, icon: Icon } = iconMap[type];
	const isConsole = useSurface() === "console";
	return (
		<div
			{...props}
			className={cn(
				"flex items-start flex-row gap-4 rounded-lg p-2",
				isConsole
					? cn(
							"gap-3 rounded-md border border-l-4 bg-card px-3 py-2",
							consoleMap[type],
						)
					: iconClassName,
				className,
			)}
		>
			<div
				className={cn(
					"shrink-0 mt-0.5",
					isConsole && cn("[&_svg]:size-4", consoleIconMap[type]),
				)}
			>
				{icon || <Icon className="text-current" />}
			</div>
			<div className="flex-1 min-w-0">
				<span
					className={cn(
						"text-sm text-current wrap-break-word overflow-wrap-anywhere whitespace-pre-wrap",
						isConsole && "text-foreground",
					)}
				>
					{children}
				</span>
			</div>
		</div>
	);
}
