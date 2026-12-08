import Box from "@cloudscape-design/components/box";
import Container from "@cloudscape-design/components/container";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";
import { ErrorState, LoadingState, SectionHeader } from "./section-header";

const RISK: Record<
	"critical" | "high" | "medium" | "info",
	{ type: StatusIndicatorProps.Type; label: string }
> = {
	critical: { type: "error", label: "Critical" },
	high: { type: "warning", label: "High" },
	medium: { type: "info", label: "Review" },
	info: { type: "success", label: "Expected" },
};

interface Props {
	serverId: string;
}

export const ExposedPortsTab = ({ serverId }: Props) => {
	const { data, isPending, isError, error, refetch, isRefetching } =
		api.serverSecurity.exposedPorts.useQuery({ serverId }, { retry: false });

	if (isPending) return <LoadingState label="Scanning listening ports..." />;
	if (isError)
		return (
			<ErrorState
				message={error.message}
				onRetry={() => refetch()}
				isRetrying={isRefetching}
			/>
		);

	const ports = data?.ports ?? [];
	const ufw = data?.ufw;
	const risky = ports.filter(
		(port) => port.risk === "critical" || port.risk === "high",
	);
	const hasDockerPorts = ports.some((port) => port.dockerName);

	return (
		<SpaceBetween size="l">
			<SectionHeader
				title="Exposed ports"
				description="Ports listening on a public interface of this server."
				onRefresh={() => refetch()}
				isRefreshing={isRefetching}
			/>

			<Container>
				<KeyValuePairs
					columns={2}
					items={[
						{
							label: "Firewall (UFW)",
							value: !ufw?.installed ? (
								<StatusIndicator type="stopped">Not installed</StatusIndicator>
							) : ufw.active ? (
								<StatusIndicator type="success">Active</StatusIndicator>
							) : (
								<StatusIndicator type="error">Inactive</StatusIndicator>
							),
						},
						{
							label: "Default incoming policy",
							value: (ufw?.active && ufw.defaultIncoming) || "-",
						},
					]}
				/>
			</Container>

			{risky.length > 0 && (
				<AlertBlock type="error">
					{risky.length} sensitive{" "}
					{risky.length === 1 ? "port is" : "ports are"} reachable from outside.
					Unless they are meant to be public, stop publishing them or restrict
					access with a firewall at your cloud provider.
				</AlertBlock>
			)}
			{hasDockerPorts && (
				<AlertBlock type="warning">
					Ports published by Docker bypass UFW rules: blocking them in UFW does
					not make them private.
				</AlertBlock>
			)}

			<Table
				variant="container"
				items={ports}
				trackBy={(p) => `${p.protocol}/${p.port}`}
				empty={
					<Box textAlign="center" color="inherit" padding="s">
						No public ports found
					</Box>
				}
				columnDefinitions={[
					{
						id: "port",
						header: "Port",
						cell: (p) => (
							<Box variant="code">
								{p.port}/{p.protocol}
							</Box>
						),
					},
					{
						id: "service",
						header: "Service",
						cell: (p) => p.label ?? "Unknown",
					},
					{
						id: "process",
						header: "Process",
						cell: (p) =>
							p.dockerName ? (
								<SpaceBetween size="xxxs">
									<span>{p.dockerName}</span>
									<Box variant="small">Docker</Box>
								</SpaceBetween>
							) : (
								(p.process ?? "-")
							),
					},
					{
						id: "addresses",
						header: "Listening on",
						cell: (p) => <Box variant="code">{p.addresses.join(", ")}</Box>,
					},
					{
						id: "risk",
						header: "Risk",
						cell: (p) => (
							<StatusIndicator type={RISK[p.risk].type}>
								{RISK[p.risk].label}
							</StatusIndicator>
						),
					},
				]}
			/>
		</SpaceBetween>
	);
};
