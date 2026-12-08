import {
	CircleCheck,
	CircleMinus,
	CircleX,
	Clock,
	Info,
	Loader2,
	type LucideIcon,
	TriangleAlert,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

export type StatusType =
	| "success"
	| "error"
	| "warning"
	| "info"
	| "stopped"
	| "pending"
	| "in-progress";

const STATUS: Record<StatusType, { icon: LucideIcon; className: string }> = {
	success: { icon: CircleCheck, className: "text-success" },
	error: { icon: CircleX, className: "text-destructive" },
	warning: { icon: TriangleAlert, className: "text-warning" },
	info: { icon: Info, className: "text-info" },
	stopped: { icon: CircleMinus, className: "text-stopped" },
	pending: { icon: Clock, className: "text-stopped" },
	"in-progress": { icon: Loader2, className: "text-info" },
};

// An icon always accompanies the colour so status never relies on colour alone.
export const StatusIndicator = ({
	type,
	children,
	className,
}: {
	type: StatusType;
	children: ReactNode;
	className?: string;
}) => {
	const { icon: Icon, className: colour } = STATUS[type];
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 text-sm font-medium",
				colour,
				className,
			)}
		>
			<Icon
				aria-hidden
				className={cn(
					"size-4 shrink-0",
					type === "in-progress" && "animate-spin",
				)}
			/>
			<span>{children}</span>
		</span>
	);
};
