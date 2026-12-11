import CloudscapeFlashbar from "@cloudscape-design/components/flashbar";
import { type ReactNode, useSyncExternalStore } from "react";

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

// Errors and warnings stay until dismissed so they aren't missed; routine
// confirmations clear themselves.
const AUTO_DISMISS_MS = 5000;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

const clearTimer = (id: string) => {
	clearTimeout(timers.get(id));
	timers.delete(id);
};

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
	clearTimer(id);
	if (entry.type === "success" || entry.type === "info") {
		timers.set(
			id,
			setTimeout(() => dismissFlash(id), AUTO_DISMISS_MS),
		);
	}
	return id;
};

export const dismissFlash = (id: string) => {
	clearTimer(id);
	emit(flashes.filter((f) => f.id !== id));
};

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

export const Flashbar = () => {
	const items = useSyncExternalStore(
		subscribe,
		() => flashes,
		() => EMPTY,
	);
	return (
		<CloudscapeFlashbar
			stackItems={items.length > 3}
			items={items.map((message) => {
				const dismissible =
					message.dismissible ?? message.type !== "in-progress";
				return {
					id: message.id,
					type: message.type,
					header: message.header,
					content: message.content,
					buttonText: message.action?.label,
					onButtonClick: message.action?.onClick,
					dismissible,
					dismissLabel: "Dismiss",
					onDismiss: dismissible ? () => dismissFlash(message.id) : undefined,
				};
			})}
			i18nStrings={{
				ariaLabel: "Notifications",
				notificationBarText: "Notifications",
				notificationBarAriaLabel: "View all notifications",
				errorIconAriaLabel: "Error",
				warningIconAriaLabel: "Warning",
				successIconAriaLabel: "Success",
				infoIconAriaLabel: "Info",
				inProgressIconAriaLabel: "In progress",
			}}
		/>
	);
};
