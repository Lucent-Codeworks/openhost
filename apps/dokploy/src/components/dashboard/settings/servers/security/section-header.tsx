import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";

interface Props {
	title: string;
	description: string;
	onRefresh: () => void;
	isRefreshing: boolean;
}

export const SectionHeader = ({
	title,
	description,
	onRefresh,
	isRefreshing,
}: Props) => (
	<Header
		variant="h2"
		description={description}
		actions={
			<Button iconName="refresh" onClick={onRefresh} loading={isRefreshing}>
				Refresh
			</Button>
		}
	>
		{title}
	</Header>
);

export const LoadingState = ({ label }: { label: string }) => (
	<Box textAlign="center" padding={{ vertical: "xxxl" }}>
		<StatusIndicator type="loading">{label}</StatusIndicator>
	</Box>
);

const CONNECTION_ERROR =
	/ECONNRESET|ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|timed out|handshake|connect/i;

interface ErrorStateProps {
	message: string;
	onRetry: () => void;
	isRetrying: boolean;
}

export const ErrorState = ({
	message,
	onRetry,
	isRetrying,
}: ErrorStateProps) => {
	const isConnectionError = CONNECTION_ERROR.test(message);
	return (
		<Box textAlign="center" padding={{ vertical: "xxl" }}>
			<SpaceBetween size="m" alignItems="center">
				<StatusIndicator type="error">
					{isConnectionError
						? "Couldn't connect to the server"
						: "Something went wrong"}
				</StatusIndicator>
				<Box variant="p" color="text-body-secondary">
					{isConnectionError
						? "openhost couldn't reach this server over SSH. Check that it's online and reachable, then try again."
						: "The server returned an error while reading this information."}
				</Box>
				<Box variant="code">{message}</Box>
				<Button iconName="refresh" onClick={onRetry} loading={isRetrying}>
					Try again
				</Button>
			</SpaceBetween>
		</Box>
	);
};
