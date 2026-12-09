import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import PieChart from "@cloudscape-design/components/pie-chart";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useMemo } from "react";
import { api } from "~/utils/api";

const LABELS: Record<string, string> = {
	Images: "Images",
	Containers: "Containers",
	"Local Volumes": "Volumes",
	"Build Cache": "Build cache",
};

const formatSize = (bytes: number): string => {
	if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
	if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
	if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${bytes} B`;
};

export const DockerDiskUsageChart = () => {
	const { data, isLoading, refetch, isRefetching } =
		api.settings.getDockerDiskUsage.useQuery(undefined, {
			refetchOnWindowFocus: false,
		});

	const { segments, totalBytes } = useMemo(() => {
		const items =
			data
				?.filter((item) => item.sizeBytes > 0)
				.map((item) => ({
					title: LABELS[item.type] ?? item.type,
					value: item.sizeBytes,
					active: item.active,
					totalCount: item.totalCount,
					reclaimable: item.reclaimable,
				})) ?? [];
		return {
			segments: items,
			totalBytes: items.reduce((sum, item) => sum + item.value, 0),
		};
	}, [data]);

	return (
		<SpaceBetween size="xs">
			<Box float="right">
				<Button
					variant="icon"
					iconName="refresh"
					ariaLabel="Refresh Docker disk usage"
					loading={isRefetching}
					onClick={() => refetch()}
				/>
			</Box>
			<PieChart
				data={segments}
				variant="donut"
				size="medium"
				hideFilter
				statusType={isLoading ? "loading" : "finished"}
				loadingText="Loading disk usage"
				innerMetricValue={formatSize(totalBytes)}
				innerMetricDescription="used"
				ariaLabel="Docker disk usage"
				segmentDescription={(datum, sum) =>
					`${formatSize(datum.value)}, ${((datum.value / sum) * 100).toFixed(0)}%`
				}
				detailPopoverContent={(datum) => [
					{ key: "Size", value: formatSize(datum.value) },
					{ key: "Active", value: `${datum.active} of ${datum.totalCount}` },
					{ key: "Reclaimable", value: datum.reclaimable },
				]}
				i18nStrings={{
					detailPopoverDismissAriaLabel: "Dismiss",
					chartAriaRoleDescription: "donut chart",
					segmentAriaRoleDescription: "segment",
				}}
				empty={
					<Box textAlign="center" color="inherit">
						No Docker disk usage data available.
					</Box>
				}
			/>
		</SpaceBetween>
	);
};
