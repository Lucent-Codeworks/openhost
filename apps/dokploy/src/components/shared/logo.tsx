import { useTheme } from "next-themes";
import { cn } from "~/lib/utils";

interface Props {
	className?: string;
	logoUrl?: string;
	logoLightUrl?: string;
}

export const Logo = ({
	className = "size-14",
	logoUrl,
	logoLightUrl,
}: Props) => {
	const { resolvedTheme } = useTheme();
	const effectiveUrl =
		resolvedTheme === "light" && logoLightUrl ? logoLightUrl : logoUrl;

	if (effectiveUrl) {
		return (
			<img
				src={effectiveUrl}
				alt="Organization Logo"
				className={cn(className, "object-contain rounded-sm")}
			/>
		);
	}

	// Kept in sync with public/icon.svg, which the favicon and console top bar use.
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 64 64"
			role="img"
			aria-label="openhost"
			className={className}
		>
			<rect width="64" height="64" rx="14" fill="#0a66c2" />
			<circle
				cx="22"
				cy="38"
				r="8.5"
				fill="none"
				stroke="#fff"
				strokeWidth="6"
			/>
			<path
				d="M38 14v32M38 32a8 8 0 0 1 16 0v14"
				fill="none"
				stroke="#fff"
				strokeWidth="6"
				strokeLinecap="round"
			/>
		</svg>
	);
};
