import { formatDistanceToNow } from "date-fns";

/** "3 days ago", with the exact local time on hover. */
export const RelativeTime = ({ date }: { date: string | Date }) => {
	const value = new Date(date);
	return (
		<time dateTime={value.toISOString()} title={value.toLocaleString()}>
			{formatDistanceToNow(value, { addSuffix: true })}
		</time>
	);
};
