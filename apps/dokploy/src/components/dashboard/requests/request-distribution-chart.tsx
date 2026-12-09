import AreaChart from "@cloudscape-design/components/area-chart";
import Box from "@cloudscape-design/components/box";
import { api } from "~/utils/api";
import type { DateRange } from "./show-requests";

export const RequestDistributionChart = ({
	dateRange,
}: {
	dateRange: DateRange;
}) => {
	const { data: stats = [], isLoading } = api.settings.readStats.useQuery(
		{
			dateRange: {
				start: dateRange.from?.toISOString(),
				end: dateRange.to?.toISOString(),
			},
		},
		{ refetchInterval: 1333 },
	);

	return (
		<AreaChart
			height={200}
			statusType={isLoading ? "loading" : "finished"}
			loadingText="Loading requests"
			series={[
				{
					title: "Requests",
					type: "area",
					data: stats.map((s) => ({ x: new Date(s.hour), y: s.count })),
				},
			]}
			xScaleType="time"
			xTitle="Time"
			yTitle="Requests"
			hideFilter
			hideLegend
			i18nStrings={{
				xTickFormatter: (d) =>
					d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
			}}
			empty={
				<Box textAlign="center" color="inherit">
					No requests in this range.
				</Box>
			}
		/>
	);
};
