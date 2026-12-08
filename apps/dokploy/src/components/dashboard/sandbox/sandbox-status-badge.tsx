import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";

type SandboxStatus = "creating" | "running" | "killed" | "error";

const TYPES: Record<SandboxStatus, StatusIndicatorProps.Type> = {
	running: "success",
	creating: "in-progress",
	killed: "stopped",
	error: "error",
};

const LABELS: Record<SandboxStatus, string> = {
	running: "Running",
	creating: "Creating",
	killed: "Killed",
	error: "Error",
};

export const SandboxStatusBadge = ({ status }: { status: SandboxStatus }) => (
	<StatusIndicator type={TYPES[status]}>{LABELS[status]}</StatusIndicator>
);
