import Box from "@cloudscape-design/components/box";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { AlertBlock } from "~/components/shared/alert-block";

interface Props {
	role: "worker" | "manager";
	data?: { version?: string; command?: string };
	isPending: boolean;
	error?: { message: string } | null;
}

export const JoinNodeSteps = ({ role, data, isPending, error }: Props) => {
	if (error) return <AlertBlock type="error">{error.message}</AlertBlock>;
	if (isPending)
		return (
			<StatusIndicator type="loading">Generating commands</StatusIndicator>
		);

	const installDocker = `curl https://get.docker.com | sh -s -- --version ${data?.version}`;

	return (
		<SpaceBetween size="l">
			<SpaceBetween size="xs">
				<Box variant="awsui-key-label">
					1. On the new server, install the matching Docker version
				</Box>
				<CopyToClipboard
					variant="inline"
					textToCopy={installDocker}
					copySuccessText="Copied"
					copyErrorText="Couldn't copy"
				/>
			</SpaceBetween>
			<SpaceBetween size="xs">
				<Box variant="awsui-key-label">2. Join the cluster as a {role}</Box>
				<CopyToClipboard
					variant="inline"
					textToCopy={data?.command ?? ""}
					copySuccessText="Copied"
					copyErrorText="Couldn't copy"
				/>
			</SpaceBetween>
		</SpaceBetween>
	);
};
