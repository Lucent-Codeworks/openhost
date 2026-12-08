import Tooltip from "@cloudscape-design/components/tooltip";
import { format, formatDistanceToNow } from "date-fns";
import { useRef, useState } from "react";
import { cn } from "~/lib/utils";

interface Props {
	date: string;
	children?: React.ReactNode;
	className?: string;
}

/** A relative date ("3 hours ago") that shows the exact time on hover. */
export const DateTooltip = ({ date, children, className }: Props) => {
	const ref = useRef<HTMLTimeElement>(null);
	const [show, setShow] = useState(false);
	const value = new Date(date);

	return (
		<>
			<time
				ref={ref}
				dateTime={value.toISOString()}
				onMouseEnter={() => setShow(true)}
				onMouseLeave={() => setShow(false)}
				className={cn("inline-flex items-center", className)}
			>
				{children} {formatDistanceToNow(value, { addSuffix: true })}
			</time>
			{show && (
				<Tooltip
					content={format(value, "PPpp")}
					getTrack={() => ref.current}
					onEscape={() => setShow(false)}
				/>
			)}
		</>
	);
};
