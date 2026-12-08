import Box from "@cloudscape-design/components/box";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import type { ReactNode } from "react";

export type KeyValueItem = {
	label: string;
	value: ReactNode;
	/** Shown under the value, for units, caveats or a secondary reading. */
	hint?: ReactNode;
};

const isEmpty = (value: ReactNode) =>
	value === null || value === undefined || value === "";

export const KeyValueGrid = ({
	items,
	columns = 3,
	className,
}: {
	items: KeyValueItem[];
	columns?: 1 | 2 | 3 | 4;
	className?: string;
}) => (
	<div className={className}>
		<KeyValuePairs
			columns={columns}
			items={items.map((item) => ({
				label: item.label,
				value: (
					<>
						{isEmpty(item.value) ? "-" : item.value}
						{item.hint && (
							<Box variant="small" color="text-body-secondary">
								{item.hint}
							</Box>
						)}
					</>
				),
			}))}
		/>
	</div>
);
