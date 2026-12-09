import CloudscapeStatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import type { ReactNode } from "react";

export type StatusType = StatusIndicatorProps.Type;

export const StatusIndicator = ({
	type,
	children,
	className,
}: {
	type: StatusType;
	children: ReactNode;
	className?: string;
}) =>
	className ? (
		<span className={className}>
			<CloudscapeStatusIndicator type={type}>
				{children}
			</CloudscapeStatusIndicator>
		</span>
	) : (
		<CloudscapeStatusIndicator type={type}>
			{children}
		</CloudscapeStatusIndicator>
	);
