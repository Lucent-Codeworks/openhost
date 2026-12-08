import type { ReactNode } from "react";

export const PageHeader = ({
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
	<div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-4">
		<div className="min-w-0">
			<h1 className="text-2xl font-bold tracking-tight">
				{title}
				{counter !== undefined && (
					<span className="ml-1.5 font-normal text-muted-foreground">
						({counter})
					</span>
				)}
			</h1>
			{description && (
				<p className="mt-1 max-w-3xl text-sm text-muted-foreground">
					{description}
				</p>
			)}
		</div>
		{actions && (
			<div className="flex flex-wrap items-center gap-2">{actions}</div>
		)}
	</div>
);
