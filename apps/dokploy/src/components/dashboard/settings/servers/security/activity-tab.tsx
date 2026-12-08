import { useCollection } from "@cloudscape-design/collection-hooks";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Grid from "@cloudscape-design/components/grid";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useState } from "react";
import { api } from "~/utils/api";
import { ErrorState, LoadingState, SectionHeader } from "./section-header";
import { type Session, SessionActions } from "./session-actions";

interface Props {
	serverId: string;
	canEdit: boolean;
}

const Stat = ({ label, value }: { label: string; value: number }) => (
	<div>
		<Box variant="awsui-key-label">{label}</Box>
		<Box variant="awsui-value-large">{value.toLocaleString()}</Box>
	</div>
);

const Empty = ({ children }: { children: string }) => (
	<Box textAlign="center" color="inherit" padding="s">
		{children}
	</Box>
);

type FailedLogin = { ip: string; attempts: number };

const FailedLoginsTable = ({
	items,
	window,
}: {
	items: FailedLogin[];
	window: string;
}) => {
	const {
		items: page,
		collectionProps,
		filterProps,
		paginationProps,
	} = useCollection(items, {
		filtering: {
			filteringFunction: (item, text) => item.ip.includes(text.trim()),
			noMatch: <Empty>No matches</Empty>,
			empty: <Empty>No failed logins</Empty>,
		},
		pagination: { pageSize: 10 },
		sorting: {
			defaultState: {
				sortingColumn: { sortingField: "attempts" },
				isDescending: true,
			},
		},
	});

	return (
		<Table
			{...collectionProps}
			variant="container"
			items={page}
			header={
				<Header counter={`(${items.length})`}>
					Top failed login sources ({window})
				</Header>
			}
			filter={
				<TextFilter {...filterProps} filteringPlaceholder="Find IP address" />
			}
			pagination={<Pagination {...paginationProps} />}
			columnDefinitions={[
				{
					id: "ip",
					header: "IP address",
					cell: (item) => <Box variant="code">{item.ip}</Box>,
					sortingField: "ip",
				},
				{
					id: "attempts",
					header: "Attempts",
					cell: (item) => item.attempts.toLocaleString(),
					sortingField: "attempts",
				},
			]}
		/>
	);
};

export const ActivityTab = ({ serverId, canEdit }: Props) => {
	const { data, isPending, isError, error, refetch, isRefetching } =
		api.serverSecurity.activity.useQuery({ serverId }, { retry: false });
	const [selected, setSelected] = useState<Session | null>(null);

	if (isPending) return <LoadingState label="Reading login activity..." />;
	if (isError)
		return (
			<ErrorState
				message={error.message}
				onRetry={() => refetch()}
				isRetrying={isRefetching}
			/>
		);

	const failedWindow =
		data.failedLoginsWindow === "logFile" ? "recent log" : "24h";
	const panelIps = data.panelIps ?? [];
	const sessions = (data.activeSessions ?? []).map((s) => ({
		...s,
		isPanelSession: !!s.from && panelIps.includes(s.from),
	}));
	const sessionKey = (s: Session) => `${s.user}-${s.terminal}`;
	const current = selected
		? (sessions.find((s) => sessionKey(s) === sessionKey(selected)) ?? null)
		: null;

	return (
		<SpaceBetween size="l">
			<SectionHeader
				title="Activity"
				description="Who is connected and recent SSH login attempts."
				onRefresh={() => refetch()}
				isRefreshing={isRefetching}
			/>

			<Container>
				<ColumnLayout columns={3} variant="text-grid">
					<Stat label="Active sessions" value={sessions.length} />
					<Stat
						label={`Failed logins (${failedWindow})`}
						value={data.failedLoginsTotal ?? 0}
					/>
					<Stat
						label={`Attacking IPs (${failedWindow})`}
						value={data.failedLoginsUniqueIps ?? 0}
					/>
				</ColumnLayout>
			</Container>

			<Table
				variant="container"
				items={sessions}
				trackBy={sessionKey}
				selectionType="single"
				selectedItems={current ? [current] : []}
				onSelectionChange={({ detail }) =>
					setSelected(detail.selectedItems[0] ?? null)
				}
				header={
					<Header
						counter={`(${sessions.length})`}
						actions={
							<SessionActions
								serverId={serverId}
								session={current}
								canEdit={canEdit}
								onDisconnected={async () => {
									setSelected(null);
									await refetch();
								}}
							/>
						}
					>
						Active sessions
					</Header>
				}
				empty={<Empty>No active sessions</Empty>}
				columnDefinitions={[
					{ id: "user", header: "User", cell: (s) => s.user },
					{ id: "terminal", header: "Terminal", cell: (s) => s.terminal },
					{
						id: "from",
						header: "From",
						cell: (s) => (
							<SpaceBetween direction="horizontal" size="xs">
								<Box variant="code">{s.from ?? "local"}</Box>
								{s.isPanelSession && <Badge color="blue">openhost</Badge>}
							</SpaceBetween>
						),
					},
					{ id: "since", header: "Since", cell: (s) => s.since },
				]}
			/>

			<Grid
				gridDefinition={[
					{ colspan: { default: 12, l: 6 } },
					{ colspan: { default: 12, l: 6 } },
				]}
			>
				<Table
					variant="container"
					items={data.recentLogins ?? []}
					header={<Header>Recent logins</Header>}
					empty={<Empty>No login history available</Empty>}
					columnDefinitions={[
						{ id: "user", header: "User", cell: (l) => l.user },
						{
							id: "from",
							header: "From",
							cell: (l) => <Box variant="code">{l.from}</Box>,
						},
						{ id: "when", header: "When", cell: (l) => l.when },
					]}
				/>
				<FailedLoginsTable
					items={data.failedLogins ?? []}
					window={failedWindow}
				/>
			</Grid>
		</SpaceBetween>
	);
};
