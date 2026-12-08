import { useEffect, useRef, useState } from "react";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";
import type {
	DockerStats,
	DockerStatsJSON,
} from "./show-free-container-monitoring";

const MAX_DATA_POINTS = 300;

const emptySeries = (): DockerStatsJSON => ({
	cpu: [],
	memory: [],
	block: [],
	network: [],
	disk: [],
});

export const defaultStats: DockerStats = {
	cpu: { value: "0%", time: "" },
	memory: { value: { used: 0, total: 0 }, time: "" },
	block: { value: { readMb: 0, writeMb: 0 }, time: "" },
	network: { value: { inputMb: 0, outputMb: 0 }, time: "" },
	disk: {
		value: { diskTotal: 0, diskUsage: 0, diskUsedPercentage: 0, diskFree: 0 },
		time: "",
	},
};

export type StatsConnection = "connecting" | "live" | "closed";

/**
 * Loads the stored history once, then appends samples streamed over the
 * docker-stats WebSocket, keeping the most recent 300.
 */
export const useContainerStats = ({
	appName,
	appType = "application",
	serviceId,
}: {
	appName: string;
	appType?: "application" | "stack" | "docker-compose";
	serviceId?: string;
}) => {
	const { data } = api.application.readAppMonitoring.useQuery(
		{ appName, serviceId },
		{ refetchOnWindowFocus: false },
	);
	const [series, setSeries] = useState<DockerStatsJSON>(emptySeries);
	const [current, setCurrent] = useState<DockerStats>(defaultStats);
	// The socket handler needs the latest sample to fill in missing metrics.
	const currentRef = useRef(current);
	currentRef.current = current;
	const [connection, setConnection] = useState<StatsConnection>("connecting");

	useEffect(() => {
		setCurrent(defaultStats);
		setSeries(emptySeries());
	}, [appName]);

	useEffect(() => {
		if (!data) return;
		setCurrent((prev) => ({
			cpu: data.cpu[data.cpu.length - 1] ?? prev.cpu,
			memory: data.memory[data.memory.length - 1] ?? prev.memory,
			block: data.block[data.block.length - 1] ?? prev.block,
			network: data.network[data.network.length - 1] ?? prev.network,
			disk: data.disk[data.disk.length - 1] ?? prev.disk,
		}));
		setSeries({
			block: data.block || [],
			cpu: data.cpu || [],
			disk: data.disk || [],
			memory: data.memory || [],
			network: data.network || [],
		});
	}, [data]);

	useEffect(() => {
		if (!appName) return;
		setConnection("connecting");

		const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
		const params = new URLSearchParams({ appName, appType });
		if (serviceId) params.append("serviceId", serviceId);
		const ws = new WebSocket(
			`${protocol}//${window.location.host}/listen-docker-stats-monitoring?${params.toString()}`,
		);

		ws.onopen = () => setConnection("live");
		ws.onmessage = (e) => {
			const value = JSON.parse(e.data);
			if (!value) return;
			const prev = currentRef.current;
			const next: DockerStats = {
				cpu: value.data.cpu ?? prev.cpu,
				memory: value.data.memory ?? prev.memory,
				block: value.data.block ?? prev.block,
				disk: value.data.disk ?? prev.disk,
				network: value.data.network ?? prev.network,
			};
			currentRef.current = next;
			setCurrent(next);
			setSeries((prevSeries) => ({
				cpu: [...prevSeries.cpu, next.cpu].slice(-MAX_DATA_POINTS),
				memory: [...prevSeries.memory, next.memory].slice(-MAX_DATA_POINTS),
				block: [...prevSeries.block, next.block].slice(-MAX_DATA_POINTS),
				network: [...prevSeries.network, next.network].slice(-MAX_DATA_POINTS),
				disk: [...prevSeries.disk, next.disk].slice(-MAX_DATA_POINTS),
			}));
		};
		ws.onclose = (e) => {
			setConnection("closed");
			if (e.reason) notify("error", { header: e.reason });
		};

		return () => {
			// A replaced socket closing late mustn't mark the new one closed.
			ws.onclose = null;
			ws.close();
		};
	}, [appName, appType, serviceId]);

	return { current, series, connection };
};
