import Alert from "@cloudscape-design/components/alert";
import type { ReactNode } from "react";

interface Props {
	type?: "info" | "success" | "warning" | "error";
	header?: ReactNode;
	/** Ignored: Cloudscape picks the icon from the type. Kept for old callers. */
	icon?: ReactNode;
	/** Applied to a wrapper, for callers that position the alert. */
	className?: string;
	action?: ReactNode;
	children?: ReactNode;
	title?: string;
}

export function AlertBlock({
	type = "info",
	header,
	children,
	className,
	action,
	title,
}: Props) {
	const alert = (
		<Alert type={type} header={header ?? title} action={action}>
			<span className="whitespace-pre-wrap wrap-break-word">{children}</span>
		</Alert>
	);
	return className ? <div className={className}>{alert}</div> : alert;
}
