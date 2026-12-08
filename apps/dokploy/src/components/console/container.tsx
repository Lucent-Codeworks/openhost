import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

export const Container = ({
	header,
	footer,
	children,
	disableContentPadding,
	className,
}: {
	header?: ReactNode;
	footer?: ReactNode;
	children: ReactNode;
	disableContentPadding?: boolean;
	className?: string;
}) => (
	<section
		className={cn(
			"rounded-lg border bg-card text-card-foreground shadow-xs",
			className,
		)}
	>
		{header && <div className="border-b px-4 py-3">{header}</div>}
		<div className={cn(!disableContentPadding && "p-4")}>{children}</div>
		{footer && <div className="border-t px-4 py-3">{footer}</div>}
	</section>
);

export const ContainerHeader = ({
	title,
	counter,
	description,
	actions,
}: {
	title: ReactNode;
	counter?: ReactNode;
	description?: ReactNode;
	actions?: ReactNode;
}) => (
	<div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
		<div className="min-w-0">
			<h2 className="text-lg font-bold leading-7">
				{title}
				{counter !== undefined && (
					<span className="ml-1.5 font-normal text-muted-foreground">
						({counter})
					</span>
				)}
			</h2>
			{description && (
				<p className="text-sm text-muted-foreground">{description}</p>
			)}
		</div>
		{actions && (
			<div className="flex flex-wrap items-center gap-2">{actions}</div>
		)}
	</div>
);
