import type { ReactNode } from "react";
import { toast } from "sonner";
import { type FlashMessage, flash } from "./flashbar";

type Notice = {
	header: string;
	content?: ReactNode;
	id?: string;
	keepOnNavigate?: boolean;
};

const TOAST = {
	success: toast.success,
	error: toast.error,
	warning: toast.warning,
	info: toast.info,
	"in-progress": toast.loading,
} satisfies Record<FlashMessage["type"], unknown>;

// Shared code runs in both shells: console pages get a flash, classic pages
// keep their toast. Reading the DOM instead of a hook lets this run from
// async handlers.
export const notify = (type: FlashMessage["type"], notice: Notice) => {
	if (document.documentElement.dataset.ui === "console") {
		return flash({ type, ...notice });
	}
	const id = TOAST[type](notice.header, {
		id: notice.id,
		description: notice.content,
	});
	return String(id);
};
