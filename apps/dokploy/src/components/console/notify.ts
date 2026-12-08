import type { ReactNode } from "react";
import { type FlashMessage, flash } from "./flashbar";

type Notice = {
	header: string;
	content?: ReactNode;
	id?: string;
	keepOnNavigate?: boolean;
};

// A plain function rather than a hook so async handlers can call it.
export const notify = (type: FlashMessage["type"], notice: Notice) =>
	flash({ type, ...notice });
