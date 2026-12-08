import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

export type KeyValueItem = {
	label: string;
	value: ReactNode;
	/** Shown under the value, for units, caveats or a secondary reading. */
	hint?: ReactNode;
};

const COLUMNS = {
	1: "",
	2: "sm:grid-cols-2",
	3: "sm:grid-cols-2 lg:grid-cols-3",
	4: "sm:grid-cols-2 lg:grid-cols-4",
} as const;

const EMPTY_VALUE = "-";

export const KeyValueGrid = ({
	items,
	columns = 3,
	className,
}: {
	items: KeyValueItem[];
	columns?: keyof typeof COLUMNS;
	className?: string;
}) => (
	<dl className={cn("grid gap-x-8 gap-y-3", COLUMNS[columns], className)}>
		{items.map((item) => (
			<div key={item.label} className="min-w-0">
				<dt className="text-xs font-bold text-muted-foreground">
					{item.label}
				</dt>
				<dd className="mt-0.5 break-words text-sm">
					{item.value === null ||
					item.value === undefined ||
					item.value === "" ? (
						<span className="text-muted-foreground">{EMPTY_VALUE}</span>
					) : (
						item.value
					)}
					{item.hint && (
						<div className="text-xs text-muted-foreground">{item.hint}</div>
					)}
				</dd>
			</div>
		))}
	</dl>
);
