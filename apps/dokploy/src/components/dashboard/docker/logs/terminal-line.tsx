import { FancyAnsi } from "fancy-ansi";
import escapeRegExp from "lodash/escapeRegExp";
import { cn } from "~/lib/utils";
import { getLogType, type LogLine, type LogType } from "./utils";

interface LogLineProps {
	log: LogLine;
	noTimestamp?: boolean;
	searchTerm?: string;
}

const fancyAnsi = new FancyAnsi();

const LEVEL_TEXT: Record<LogType, string> = {
	error: "text-destructive",
	warning: "text-warning",
	debug: "text-muted-foreground",
	success: "text-success",
	info: "text-info",
};

const LEVEL_ROW: Record<LogType, string> = {
	error: "border-l-destructive bg-destructive/10",
	warning: "border-l-warning bg-warning/10",
	debug: "border-l-transparent",
	success: "border-l-transparent",
	info: "border-l-transparent",
};

export function TerminalLine({ log, noTimestamp, searchTerm }: LogLineProps) {
	const { timestamp, message, rawTimestamp } = log;
	const { type } = getLogType(message);

	const formattedTime = timestamp
		? timestamp.toLocaleString([], {
				month: "2-digit",
				day: "2-digit",
				hour: "2-digit",
				minute: "2-digit",
				year: "2-digit",
				second: "2-digit",
			})
		: "--- No time found ---";

	const highlightMessage = (text: string, term: string) => {
		if (!term) {
			return (
				<span
					className="transition-colors"
					dangerouslySetInnerHTML={{
						__html: fancyAnsi.toHtml(text),
					}}
				/>
			);
		}

		const htmlContent = fancyAnsi.toHtml(text);
		const searchRegex = new RegExp(`(${escapeRegExp(term)})`, "gi");

		const modifiedContent = htmlContent.replace(
			searchRegex,
			(match) =>
				`<span class="bg-orange-200/80 dark:bg-orange-900/80 font-bold">${match}</span>`,
		);

		return (
			<span
				className="transition-colors"
				dangerouslySetInnerHTML={{ __html: modifiedContent }}
			/>
		);
	};

	return (
		<div
			className={cn(
				"flex items-baseline gap-3 border-l-2 px-3 font-mono text-xs leading-5 hover:bg-muted/60",
				LEVEL_ROW[type],
			)}
		>
			{!noTimestamp && (
				<span
					className="shrink-0 select-none whitespace-nowrap tabular-nums text-muted-foreground"
					title={rawTimestamp ?? undefined}
				>
					{formattedTime}
				</span>
			)}
			<span
				className={cn(
					"w-14 shrink-0 select-none text-[10px] font-semibold uppercase",
					LEVEL_TEXT[type],
				)}
			>
				{type}
			</span>
			<span className="min-w-0 whitespace-pre-wrap break-words text-foreground">
				{highlightMessage(message, searchTerm || "")}
			</span>
		</div>
	);
}
