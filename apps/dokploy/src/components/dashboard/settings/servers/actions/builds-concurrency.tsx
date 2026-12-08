import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

const MAX_CONCURRENCY = 100;

interface Props {
	/**
	 * When provided, configures concurrency for that remote server. When
	 * omitted, configures the local Dokploy web server.
	 */
	serverId?: string;
	/** Optional title override (e.g. the server name in a list). */
	label?: string;
}

/**
 * Control to set the number of concurrent builds, either for a remote server
 * (`serverId` provided) or the local web server (omitted). Not shown in cloud.
 */
export const BuildsConcurrency = ({ serverId, label }: Props) => {
	const { data: isCloud } = api.settings.isCloud.useQuery();

	const serverQuery = api.server.one.useQuery(
		{ serverId: serverId ?? "" },
		{ enabled: !!serverId },
	);
	const webServerQuery = api.settings.getWebServerSettings.useQuery(undefined, {
		enabled: !serverId,
	});

	const current = serverId
		? serverQuery.data?.buildsConcurrency
		: webServerQuery.data?.buildsConcurrency;
	const refetch = serverId ? serverQuery.refetch : webServerQuery.refetch;

	const updateServer = api.server.updateBuildsConcurrency.useMutation();
	const updateWebServer = api.settings.updateBuildsConcurrency.useMutation();
	const isPending = serverId
		? updateServer.isPending
		: updateWebServer.isPending;

	const [value, setValue] = useState("1");

	useEffect(() => {
		if (current) {
			setValue(String(current));
		}
	}, [current]);

	// Concurrent builds are a self-hosted feature; not shown in cloud.
	if (isCloud) return null;

	const clamp = (n: number) => Math.min(MAX_CONCURRENCY, Math.max(1, n));

	const handleSave = async () => {
		const parsed = clamp(Number.parseInt(value, 10) || 1);
		setValue(String(parsed));
		try {
			if (serverId) {
				await updateServer.mutateAsync({ serverId, buildsConcurrency: parsed });
			} else {
				await updateWebServer.mutateAsync({ buildsConcurrency: parsed });
			}
			await refetch();
			notify("success", { header: "Updated builds concurrency" });
		} catch {
			notify("error", { header: "Couldn't update builds concurrency" });
		}
	};

	const hasChanges = Number(value) !== (current ?? 1);

	return (
		<Container>
			<div className="flex flex-wrap items-center justify-between gap-4">
				<SpaceBetween direction="horizontal" size="xs" alignItems="center">
					<Box fontWeight="bold">
						{label ?? serverQuery.data?.name ?? "Dokploy server"}
					</Box>
					<Badge color="grey">
						{serverId
							? (serverQuery.data?.ipAddress ?? "remote server")
							: "local host"}
					</Badge>
				</SpaceBetween>
				<SpaceBetween direction="horizontal" size="xs" alignItems="center">
					<div className="w-24">
						<Input
							type="number"
							inputMode="numeric"
							value={value}
							onChange={({ detail }) => setValue(detail.value)}
							ariaLabel="Concurrent builds"
						/>
					</div>
					<Button
						onClick={() => void handleSave()}
						loading={isPending}
						disabled={!hasChanges}
					>
						Save
					</Button>
				</SpaceBetween>
			</div>
		</Container>
	);
};
