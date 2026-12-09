import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { formatDistanceToNow } from "date-fns";
import { api } from "~/utils/api";
import { ErrorState, LoadingState, SectionHeader } from "./section-header";

interface Props {
	serverId: string;
}

const STALE_PACKAGE_LISTS_MS = 7 * 24 * 60 * 60 * 1000;

export const UpdatesTab = ({ serverId }: Props) => {
	const { data, isPending, isError, error, refetch, isRefetching } =
		api.serverSecurity.pendingUpdates.useQuery({ serverId }, { retry: false });

	if (isPending) return <LoadingState label="Checking pending updates" />;
	if (isError)
		return (
			<ErrorState
				message={error.message}
				onRetry={() => refetch()}
				isRetrying={isRefetching}
			/>
		);

	const pending = data.pendingSecurityUpdates ?? [];
	const rebootRequiredBy = data.rebootRequiredBy ?? [];
	const listsAreStale =
		!data.listsUpdatedAt ||
		Date.now() - data.listsUpdatedAt > STALE_PACKAGE_LISTS_MS;

	return (
		<SpaceBetween size="l">
			<SectionHeader
				title="Updates"
				description="Operating system security patches available for this server."
				onRefresh={() => refetch()}
				isRefreshing={isRefetching}
			/>

			{!data.supported ? (
				<Alert type="info">
					Update checks are only supported on Debian and Ubuntu servers.
				</Alert>
			) : !data.checkSucceeded ? (
				<Alert type="error" header="Couldn't read the pending updates from apt">
					Run <Box variant="code">apt list --upgradable</Box> on the server to
					see the error.
				</Alert>
			) : (
				<SpaceBetween size="l">
					{listsAreStale ? (
						<Alert type="warning">
							The package lists{" "}
							{data.listsUpdatedAt
								? `were last refreshed ${formatDistanceToNow(data.listsUpdatedAt, { addSuffix: true })}`
								: "have never been refreshed"}
							, so this list may be missing updates. Run{" "}
							<Box variant="code">apt update</Box> on the server to refresh
							them.
						</Alert>
					) : (
						<Box variant="small" color="text-body-secondary">
							Package lists refreshed{" "}
							{formatDistanceToNow(data.listsUpdatedAt ?? 0, {
								addSuffix: true,
							})}
							.
						</Box>
					)}
					<Container header={<Header variant="h3">Status</Header>}>
						<KeyValuePairs
							columns={2}
							items={[
								{
									label: "Pending security updates",
									value: (
										<StatusIndicator
											type={pending.length > 0 ? "warning" : "success"}
										>
											{pending.length > 0
												? `${pending.length} pending`
												: "Up to date"}
										</StatusIndicator>
									),
								},
								{
									label: "Reboot required",
									value: (
										<SpaceBetween size="xxs">
											<StatusIndicator
												type={data.rebootRequired ? "warning" : "success"}
											>
												{data.rebootRequired ? "Yes" : "No"}
											</StatusIndicator>
											<Box variant="small" color="text-body-secondary">
												{data.rebootRequired
													? `Updates to ${rebootRequiredBy.join(", ") || "system packages"} take effect after a reboot.`
													: "No reboot is needed."}
											</Box>
										</SpaceBetween>
									),
								},
							]}
						/>
					</Container>
					{pending.length > 0 && (
						<Container
							header={
								<Header variant="h3" counter={`(${pending.length})`}>
									Packages with security updates
								</Header>
							}
						>
							<div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
								{pending.map((pkg) => (
									<Box key={pkg} variant="code">
										{pkg}
									</Box>
								))}
							</div>
						</Container>
					)}
				</SpaceBetween>
			)}
		</SpaceBetween>
	);
};
