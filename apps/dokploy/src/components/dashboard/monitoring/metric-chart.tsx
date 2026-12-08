import Box from "@cloudscape-design/components/box";
import LineChart from "@cloudscape-design/components/line-chart";
import { format } from "date-fns";
import { useMemo } from "react";

export type MetricSeries<T> = {
	title: string;
	value: (point: T) => number;
};

type Props<T> = {
	ariaLabel: string;
	points: T[];
	time: (point: T) => string | number | Date;
	series: MetricSeries<T>[];
	formatValue: (value: number) => string;
	yDomain?: [number, number];
	height?: number;
	loading?: boolean;
};

/** A time series chart for monitoring samples, one line per metric. */
export const MetricChart = <T,>({
	ariaLabel,
	points,
	time,
	series,
	formatValue,
	yDomain,
	height = 160,
	loading,
}: Props<T>) => {
	const data = useMemo(
		() =>
			series.map((s) => ({
				title: s.title,
				type: "line" as const,
				valueFormatter: formatValue,
				data: points
					.map((point) => ({ x: new Date(time(point)), y: s.value(point) }))
					.filter((d) => !Number.isNaN(d.x.getTime()) && Number.isFinite(d.y)),
			})),
		[points, series, formatValue, time],
	);

	return (
		<LineChart
			series={data}
			xScaleType="time"
			yDomain={yDomain}
			height={height}
			hideFilter
			hideLegend={series.length === 1}
			fitHeight={false}
			ariaLabel={ariaLabel}
			statusType={loading ? "loading" : "finished"}
			loadingText="Loading metrics"
			xTickFormatter={(d) => format(d, "HH:mm:ss")}
			yTickFormatter={formatValue}
			i18nStrings={{ detailPopoverDismissAriaLabel: "Dismiss" }}
			empty={
				<Box textAlign="center" color="inherit">
					Waiting for data
				</Box>
			}
		/>
	);
};
