import {
	CircleCheck,
	CircleX,
	Info,
	Loader2,
	type LucideIcon,
	TriangleAlert,
	X,
} from "lucide-react";
import { type ReactNode, useSyncExternalStore } from "react";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

export type FlashType =
	| "success"
	| "error"
	| "warning"
	| "info"
	| "in-progress";

export type FlashMessage = {
	id: string;
	type: FlashType;
	header: ReactNode;
	content?: ReactNode;
	action?: { label: string; onClick: () => void };
	dismissible?: boolean;
	// Survives the next route change, for flows that act and then navigate
	// to the result (create, then open the new resource).
	keepOnNavigate?: boolean;
};

let flashes: FlashMessage[] = [];
const listeners = new Set<() => void>();
const EMPTY: FlashMessage[] = [];

const emit = (next: FlashMessage[]) => {
	flashes = next;
	for (const listener of listeners) listener();
};

let nextId = 0;

// Posting with an existing id replaces that flash in place, so an
// in-progress message can turn into its result.
export const flash = (message: Omit<FlashMessage, "id"> & { id?: string }) => {
	const id = message.id ?? `flash-${++nextId}`;
	const entry = { ...message, id };
	emit(
		flashes.some((f) => f.id === id)
			? flashes.map((f) => (f.id === id ? entry : f))
			: [entry, ...flashes],
	);
	return id;
};

export const dismissFlash = (id: string) =>
	emit(flashes.filter((f) => f.id !== id));

export const clearFlashesOnNavigate = () => {
	if (flashes.length === 0) return;
	emit(
		flashes
			.filter((f) => f.keepOnNavigate || f.type === "in-progress")
			.map((f) => ({ ...f, keepOnNavigate: false })),
	);
};

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

const STYLE: Record<FlashType, { icon: LucideIcon; className: string }> = {
	success: {
		icon: CircleCheck,
		className: "border-success/40 bg-success/10 [&_[data-icon]]:text-success",
	},
	error: {
		icon: CircleX,
		className:
			"border-destructive/40 bg-destructive/10 [&_[data-icon]]:text-destructive",
	},
	warning: {
		icon: TriangleAlert,
		className: "border-warning/40 bg-warning/10 [&_[data-icon]]:text-warning",
	},
	info: {
		icon: Info,
		className: "border-info/40 bg-info/10 [&_[data-icon]]:text-info",
	},
	"in-progress": {
		icon: Loader2,
		className: "border-info/40 bg-info/10 [&_[data-icon]]:text-info",
	},
};

const FlashItem = ({ message }: { message: FlashMessage }) => {
	const { icon: Icon, className } = STYLE[message.type];
	const dismissible = message.dismissible ?? message.type !== "in-progress";
	return (
		<li
			className={cn(
				"flex items-start gap-3 rounded-md border bg-background px-4 py-2.5 text-sm shadow-xs",
				className,
			)}
		>
			<Icon
				data-icon
				aria-hidden
				className={cn(
					"mt-0.5 size-4 shrink-0",
					message.type === "in-progress" && "animate-spin",
				)}
			/>
			<div className="min-w-0 flex-1">
				<p className="font-semibold">{message.header}</p>
				{message.content && (
					<div className="mt-0.5 text-muted-foreground">{message.content}</div>
				)}
			</div>
			{message.action && (
				<Button
					variant="outline"
					size="sm"
					className="h-7 shrink-0 bg-background"
					onClick={message.action.onClick}
				>
					{message.action.label}
				</Button>
			)}
			{dismissible && (
				<Button
					variant="ghost"
					size="icon-sm"
					className="-mr-2 size-7 shrink-0"
					aria-label="Dismiss notification"
					onClick={() => dismissFlash(message.id)}
				>
					<X />
				</Button>
			)}
		</li>
	);
};

export const Flashbar = () => {
	const items = useSyncExternalStore(
		subscribe,
		() => flashes,
		() => EMPTY,
	);
	return (
		// Always rendered so screen readers have a live region before the
		// first message arrives.
		<section
			aria-label="Notifications"
			aria-live="polite"
			className={cn(
				"sticky top-(--topbar-offset) z-20 bg-background",
				items.length > 0 && "pt-2 pb-3",
			)}
		>
			{items.length > 0 && (
				<ul className="flex flex-col gap-2">
					{items.map((message) => (
						<FlashItem key={message.id} message={message} />
					))}
				</ul>
			)}
		</section>
	);
};
