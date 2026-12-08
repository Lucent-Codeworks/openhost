import { FancyAnsi } from "fancy-ansi";
import escapeRegExp from "lodash/escapeRegExp";
import { Badge } from "~/components/ui/badge";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "~/components/ui/tooltip";
import { useSurface } from "~/lib/surface";
import { cn } from "~/lib/utils";
import { getLogType, type LogLine, type LogType } from "./utils";

interface LogLineProps {
	log: LogLine;
	noTimestamp?: boolean;
	searchTerm?: string;
}

const fancyAnsi = new FancyAnsi();

// The console labels levels with text colour rather than filled pills.
const CONSOLE_LEVEL: Record<LogType, string> = {
	error: "text-destructive",
	warning: "text-warning",
	debug: "text-muted-foreground",
	success: "text-success",
	info: "text-info",
};

const CONSOLE_ROW: Record<LogType, string> = {
	error: "border-l-destructive bg-destructive/10",
	warning: "border-l-warning bg-warning/10",
	debug: "border-l-transparent",
	success: "border-l-transparent",
	info: "border-l-transparent",
};

const pad = (n: number) => String(n).padStart(2, "0");

// Fixed width and 24-hour so the column never wraps and rows line up.
const consoleTime = (date: Date) =>
	`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

export function TerminalLine({ log, noTimestamp, searchTerm }: LogLineProps) {
	const { timestamp, message, rawTimestamp } = log;
	const { type, variant, color } = getLogType(message);
	const isConsole = useSurface() === "console";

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

	const tooltip = (color: string, timestamp: string | null) => {
		const square = (
			<div
				className={cn("w-2 min-h-4 h-full flex-shrink-0 rounded-[3px]", color)}
			/>
		);
		return timestamp ? (
			<TooltipProvider delayDuration={0} disableHoverableContent>
				<Tooltip>
					<TooltipTrigger asChild>{square}</TooltipTrigger>
					<TooltipContent
						sideOffset={5}
						className="bg-popover border-border z-99999"
					>
						<p className="text text-xs text-muted-foreground break-all max-w-md">
							<pre>{timestamp}</pre>
						</p>
					</TooltipContent>
				</Tooltip>
			</TooltipProvider>
		) : (
			square
		);
	};

	if (isConsole) {
		return (
			<div
				className={cn(
					"flex items-baseline gap-3 border-l-2 px-3 font-mono text-xs leading-5 hover:bg-muted/60",
					CONSOLE_ROW[type],
				)}
			>
				{!noTimestamp && (
					<span
						className="shrink-0 select-none whitespace-nowrap tabular-nums text-muted-foreground"
						title={rawTimestamp ?? undefined}
					>
						{timestamp ? consoleTime(timestamp) : "—"}
					</span>
				)}
				<span
					className={cn(
						"w-14 shrink-0 select-none text-[10px] font-semibold uppercase",
						CONSOLE_LEVEL[type],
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

	return (
		<div
			className={cn(
				"font-mono text-xs flex flex-col sm:flex-row gap-1 sm:gap-3 py-2 sm:py-0.5 group",
				type === "error"
					? "bg-red-500/10 hover:bg-red-500/15"
					: type === "warning"
						? "bg-yellow-500/10 hover:bg-yellow-500/15"
						: type === "debug"
							? "bg-orange-500/10 hover:bg-orange-500/15"
							: "hover:bg-gray-200/50 dark:hover:bg-gray-800/50",
			)}
		>
			{" "}
			<div className="flex items-start gap-x-2">
				{/* Icon to expand the log item maybe implement a collapsible later */}
				{/* <Square className="size-4 text-muted-foreground opacity-0 group-hover/logitem:opacity-100 transition-opacity" /> */}
				{tooltip(color, rawTimestamp)}
				{!noTimestamp && (
					<span className="select-none pl-2 text-muted-foreground w-auto sm:w-40 flex-shrink-0">
						{formattedTime}
					</span>
				)}

				<Badge
					variant={variant}
					className="w-14 justify-center text-[10px] px-1 py-0"
				>
					{type}
				</Badge>
			</div>
			<span className="dark:text-gray-200 font-mono text-foreground whitespace-pre-wrap break-all">
				{highlightMessage(message, searchTerm || "")}
			</span>
		</div>
	);
}
