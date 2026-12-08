import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import DateRangePicker, {
	type DateRangePickerProps,
} from "@cloudscape-design/components/date-range-picker";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";
import { RequestDistributionChart } from "./request-distribution-chart";
import { RequestsTable } from "./requests-table";

export type LogEntry = NonNullable<
	RouterOutputs["settings"]["readStatsLogs"]["data"]
>[0];

export type DateRange = { from?: Date; to?: Date };

const DEFAULT_RANGE: DateRangePickerProps.Value = {
	type: "relative",
	amount: 3,
	unit: "day",
};

const UNIT_MS: Record<string, number> = {
	second: 1000,
	minute: 60_000,
	hour: 3_600_000,
	day: 86_400_000,
	week: 604_800_000,
	month: 2_592_000_000,
	year: 31_536_000_000,
};

const toRange = (value: DateRangePickerProps.Value | null): DateRange => {
	if (!value) return {};
	if (value.type === "absolute")
		return { from: new Date(value.startDate), to: new Date(value.endDate) };
	const to = new Date();
	return {
		from: new Date(to.getTime() - value.amount * (UNIT_MS[value.unit] ?? 0)),
		to,
	};
};

export const ShowRequests = () => {
	const follow = useFollow();
	const { data: isActive, refetch } =
		api.settings.haveActivateRequests.useQuery();
	const { mutateAsync: toggleRequests } =
		api.settings.toggleRequests.useMutation();
	const { data: cleanup } = api.settings.getLogCleanupStatus.useQuery();
	const updateCleanup = api.settings.updateLogCleanup.useMutation();
	const [cron, setCron] = useState("");
	const [range, setRange] = useState<DateRangePickerProps.Value | null>(
		DEFAULT_RANGE,
	);
	const dateRange = useMemo(() => toRange(range), [range]);

	const { data: anyLogs } = api.settings.readStatsLogs.useQuery(
		{ page: { pageIndex: 0, pageSize: 1 } },
		{ enabled: !!isActive, refetchInterval: 5000 },
	);
	// Logs only start once Traefik reloads, so an active toggle with no logs means it hasn't yet.
	const needsReload = isActive && (anyLogs?.totalCount ?? 0) === 0;

	useEffect(() => {
		if (cleanup) setCron(cleanup.cronExpression || "0 0 * * *");
	}, [cleanup]);

	const saveCleanup = async () => {
		if (!cron.trim()) {
			notify("error", { header: "Enter a cron expression" });
			return;
		}
		await updateCleanup
			.mutateAsync({ cronExpression: cron })
			.then(() => notify("success", { header: "Log cleanup schedule saved" }))
			.catch((error) =>
				notify("error", {
					header: "Couldn't save the log cleanup schedule",
					content: error instanceof Error ? error.message : undefined,
				}),
			);
	};

	return (
		<SpaceBetween size="l">
			<Container
				header={
					<Header
						variant="h1"
						description="Incoming requests that pass through Traefik."
						actions={
							<DialogAction
								title={isActive ? "Deactivate requests?" : "Activate requests?"}
								confirmLabel={isActive ? "Deactivate" : "Activate"}
								description="Reload Traefik afterwards to apply the change."
								onClick={async () => {
									await toggleRequests({ enable: !isActive })
										.then(() => {
											refetch();
											notify("success", {
												header: isActive
													? "Requests deactivated"
													: "Requests activated",
											});
										})
										.catch((err) =>
											notify("error", {
												header: "Couldn't change requests",
												content: err.message,
											}),
										);
								}}
							>
								<Button variant={isActive ? "normal" : "primary"}>
									{isActive ? "Deactivate" : "Activate"}
								</Button>
							</DialogAction>
						}
					>
						Requests
					</Header>
				}
			>
				<SpaceBetween size="l">
					{needsReload && (
						<Alert type="warning">
							Reload Traefik to start collecting requests. You can reload it in{" "}
							<Link href="/dashboard/settings/server" onFollow={follow}>
								server settings
							</Link>
							.
						</Alert>
					)}
					<FormField
						label="Log cleanup schedule"
						description="At this time the access log is trimmed to its last 1000 entries and Traefik reopens its log files. Defaults to daily at midnight."
						secondaryControl={
							<Button loading={updateCleanup.isPending} onClick={saveCleanup}>
								Save schedule
							</Button>
						}
					>
						<Input
							value={cron}
							placeholder="0 0 * * *"
							onChange={({ detail }) => setCron(detail.value)}
						/>
					</FormField>
				</SpaceBetween>
			</Container>
			{isActive ? (
				<Container
					header={
						<Header
							variant="h2"
							actions={
								<DateRangePicker
									value={range}
									onChange={({ detail }) => setRange(detail.value)}
									placeholder="Filter by a date range"
									relativeOptions={[
										{ key: "1h", amount: 1, unit: "hour", type: "relative" },
										{ key: "1d", amount: 1, unit: "day", type: "relative" },
										{ key: "3d", amount: 3, unit: "day", type: "relative" },
										{ key: "7d", amount: 7, unit: "day", type: "relative" },
									]}
									isValidRange={() => ({ valid: true })}
									rangeSelectorMode="default"
								/>
							}
						>
							Traffic
						</Header>
					}
				>
					<SpaceBetween size="l">
						<RequestDistributionChart dateRange={dateRange} />
						<RequestsTable dateRange={dateRange} />
					</SpaceBetween>
				</Container>
			) : (
				<Container>
					<Box textAlign="center" color="inherit" padding="xl">
						<b>Requests aren't active</b>
						<Box variant="p" color="inherit">
							Activate requests to see incoming traffic and monitor your
							applications' usage, then reload Traefik.
						</Box>
					</Box>
				</Container>
			)}
		</SpaceBetween>
	);
};
