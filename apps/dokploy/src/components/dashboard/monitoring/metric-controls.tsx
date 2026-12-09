import Alert from "@cloudscape-design/components/alert";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";

const DATA_POINTS = ["50", "200", "500", "800", "1200", "1600", "2000", "all"];
const REFRESH_SECONDS = ["5", "10", "20", "30"];

export type DataPoints = (typeof DATA_POINTS)[number];

export const useMetricControls = () => {
	const [dataPoints, setDataPoints] = useState<DataPoints>("50");
	const [refreshSeconds, setRefreshSeconds] = useState("5");
	return {
		dataPoints,
		setDataPoints,
		refreshSeconds,
		setRefreshSeconds,
		// Fetching every point is heavy, so "all" loads once instead of polling.
		refetchInterval:
			dataPoints === "all" ? undefined : Number(refreshSeconds) * 1000,
	};
};

const pointsOption = (value: string) => ({
	value,
	label: value === "all" ? "All points" : `${value} points`,
});
const refreshOption = (value: string) => ({
	value,
	label: `Every ${value} seconds`,
});

export const MetricControls = ({
	controls,
}: {
	controls: ReturnType<typeof useMetricControls>;
}) => (
	<SpaceBetween direction="horizontal" size="xs">
		<Select
			selectedOption={pointsOption(controls.dataPoints)}
			onChange={({ detail }) =>
				controls.setDataPoints(detail.selectedOption.value ?? "50")
			}
			options={DATA_POINTS.map(pointsOption)}
			ariaLabel="Data points"
		/>
		<Select
			selectedOption={refreshOption(controls.refreshSeconds)}
			onChange={({ detail }) =>
				controls.setRefreshSeconds(detail.selectedOption.value ?? "5")
			}
			options={REFRESH_SECONDS.map(refreshOption)}
			disabled={controls.dataPoints === "all"}
			ariaLabel="Refresh interval"
		/>
	</SpaceBetween>
);

export const MetricsError = ({
	error,
	url,
	subject,
}: {
	error: unknown;
	url: string;
	subject?: string;
}) => (
	<Alert
		type="error"
		header={
			subject ? `Couldn't load metrics for ${subject}` : "Couldn't load metrics"
		}
	>
		{error instanceof Error
			? error.message
			: "Check that the monitoring service is configured correctly."}
		<br />
		URL: {url}
	</Alert>
);
