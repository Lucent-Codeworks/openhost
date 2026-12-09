import Tiles from "@cloudscape-design/components/tiles";
import type { ComponentType, ReactNode } from "react";

export type Choice<V extends string> = {
	value: V;
	label: string;
	description?: ReactNode;
	icon?: ComponentType<{ className?: string }>;
	disabled?: boolean;
};

/** A radio group drawn as tiles, for choices that need a line of explanation. */
export function ChoiceTiles<V extends string>({
	value,
	onChange,
	choices,
	ariaLabel,
	columns = 2,
}: {
	value: V;
	onChange: (value: V) => void;
	choices: Choice<V>[];
	ariaLabel: string;
	columns?: 2 | 3;
}) {
	return (
		<Tiles
			value={value}
			onChange={({ detail }) => onChange(detail.value as V)}
			ariaLabel={ariaLabel}
			columns={columns}
			items={choices.map(
				({ value, label, description, icon: Icon, disabled }) => ({
					value,
					label,
					description,
					disabled,
					image: Icon ? <Icon className="size-5" /> : undefined,
				}),
			)}
		/>
	);
}
