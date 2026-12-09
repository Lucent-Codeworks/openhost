import Box from "@cloudscape-design/components/box";

/** A project tag: a swatch in the tag's own colour beside its name. */
export const TagLabel = ({
	name,
	color,
}: {
	name: string;
	color?: string | null;
}) => (
	<span className="inline-flex items-center gap-1.5 whitespace-nowrap">
		<span
			aria-hidden
			className="size-2.5 shrink-0 rounded-full border border-black/10 dark:border-white/20"
			style={{ background: color || "currentColor" }}
		/>
		<Box variant="span">{name}</Box>
	</span>
);
