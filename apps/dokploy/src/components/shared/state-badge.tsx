import type { ReactNode } from "react";
import { StatusIndicator } from "~/components/console/status-indicator";
import { Badge } from "~/components/ui/badge";
import { useSurface } from "~/lib/surface";

const CLASSIC_VARIANT = {
	success: "default",
	stopped: "secondary",
	error: "destructive",
} as const;

/** A short state label: a badge in classic panels, a status indicator in the console. */
export const StateBadge = ({
	tone,
	children,
}: {
	tone: keyof typeof CLASSIC_VARIANT;
	children: ReactNode;
}) =>
	useSurface() === "console" ? (
		<StatusIndicator type={tone}>{children}</StatusIndicator>
	) : (
		<Badge variant={CLASSIC_VARIANT[tone]}>{children}</Badge>
	);
