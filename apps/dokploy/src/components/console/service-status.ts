import type { StatusType } from "./status-indicator";

export type DeployStatus = "idle" | "running" | "done" | "error";

// "running" is set while a deploy is in progress, not while the service is up.
export const DEPLOY_STATUS: Record<
	DeployStatus,
	{ type: StatusType; label: string; rank: number }
> = {
	error: { type: "error", label: "Failed", rank: 0 },
	running: { type: "in-progress", label: "Deploying", rank: 1 },
	done: { type: "success", label: "Deployed", rank: 2 },
	idle: { type: "stopped", label: "Not deployed", rank: 3 },
};
