import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";

interface Props {
	children?: ReactNode;
	serverId?: string;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const UpdateTraefikVersion = ({
	children,
	serverId,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [isWaiting, setIsWaiting] = useState(false);
	const utils = api.useUtils();

	const { data, isPending, isFetching, refetch, error, isError } =
		api.settings.getTraefikOverview.useQuery(
			{ serverId },
			{
				enabled: isOpen,
				retry: false,
				refetchInterval: (query) =>
					query.state.data?.isUpdating ? 3000 : false,
			},
		);

	const { mutateAsync: updateTraefik, isPending: isUpdating } =
		api.settings.updateTraefik.useMutation();

	const isInProgress = isUpdating || isWaiting || !!data?.isUpdating;

	// /api/health can't see a remote server's Traefik, so poll its overview.
	const waitForTraefik = async (): Promise<
		{ ok: true } | { ok: false; error: string | null }
	> => {
		const deadline = Date.now() + 90_000;
		let confirmedStart: string | null = null;
		await wait(8000);
		while (Date.now() < deadline) {
			try {
				const overview = await utils.client.settings.getTraefikOverview.query({
					serverId,
				});
				if (!overview.isUpdating && overview.lastUpdateError) {
					return { ok: false, error: overview.lastUpdateError };
				}
				const isUp =
					!overview.isUpdating &&
					overview.state === "running" &&
					overview.versionStatus === "up-to-date" &&
					!!overview.startedAt;
				// A crash-looping container is briefly running; require the same start twice.
				if (isUp && overview.startedAt === confirmedStart) {
					return { ok: true };
				}
				confirmedStart = isUp ? overview.startedAt : null;
			} catch {
				// Expected while the UI is served through the Traefik being replaced.
			}
			await wait(3000);
		}
		return { ok: false, error: null };
	};

	const handleUpdate = async () => {
		try {
			await updateTraefik({ serverId });
			setIsWaiting(true);
			const result = await waitForTraefik();
			if (result.ok) {
				notify("success", { header: "Traefik updated" });
			} else {
				notify("error", {
					header: "Traefik update failed",
					content:
						result.error ??
						`Traefik isn't running v${data?.recommendedVersion} yet. Check View logs for errors.`,
				});
			}
		} catch (error) {
			notify("error", {
				header: "Couldn't update Traefik",
				content: (error as Error)?.message,
			});
		} finally {
			setIsWaiting(false);
			refetch();
		}
	};

	return (
		<>
			{children && <Trigger onOpen={() => setIsOpen(true)}>{children}</Trigger>}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				header="Traefik update"
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						cancelLabel="Close"
						primaryLabel={
							data?.versionStatus === "outdated"
								? `Update to v${data.recommendedVersion}`
								: "Update"
						}
						onPrimary={handleUpdate}
						loading={isInProgress}
						disabled={
							data?.versionStatus !== "outdated" ||
							data.state !== "running" ||
							isError ||
							isFetching
						}
						extra={
							<Button
								iconName="refresh"
								onClick={() => refetch()}
								loading={isFetching && !isPending && !isInProgress}
								disabled={isInProgress}
							>
								Check again
							</Button>
						}
					/>
				}
			>
				<SpaceBetween size="m">
					<Box color="text-body-secondary">
						Compares the running Traefik with the version this openhost release
						recommends.
					</Box>
					{isError && !isInProgress && (
						<AlertBlock type="error">{error?.message}</AlertBlock>
					)}
					{isPending && !isError ? (
						<StatusIndicator type="loading">
							Checking Traefik version
						</StatusIndicator>
					) : (
						data &&
						(!isError || isInProgress) && (
							<>
								{data.versionStatus !== "not-found" && (
									<KeyValuePairs
										columns={2}
										items={[
											{
												label: "Installed version",
												value:
													data.currentVersion && data.versionStatus !== "custom"
														? `v${data.currentVersion}`
														: data.image,
											},
											{
												label: "Recommended version",
												value: `v${data.recommendedVersion}`,
											},
										]}
									/>
								)}
								{data.lastUpdateError && !isInProgress && (
									<AlertBlock type="error">
										Last update failed: {data.lastUpdateError}
									</AlertBlock>
								)}
								{data.versionStatus !== "not-found" &&
									data.state !== "running" && (
										<AlertBlock type="error">
											{data.state === "restarting"
												? "Traefik keeps restarting, so your applications are unreachable. Check View logs for the error."
												: `Traefik is not running (${data.state ?? "unknown"}), so your applications are unreachable. Use Reload to start it${data.versionStatus === "outdated" ? ", then update it" : ""}.`}
										</AlertBlock>
									)}
								{data.versionStatus === "outdated" && (
									<AlertBlock type="warning">
										openhost recommends Traefik v{data.recommendedVersion}.
										Updating is optional and recreates the Traefik container, so
										your applications may be unreachable for a few seconds. Env
										variables and port mappings are kept.
									</AlertBlock>
								)}
								{data.versionStatus === "up-to-date" &&
									data.state === "running" && (
										<AlertBlock type="success">
											Traefik is on the recommended version.
										</AlertBlock>
									)}
								{data.versionStatus === "newer" && (
									<AlertBlock type="info">
										Traefik is newer than the recommended version. No update
										needed.
									</AlertBlock>
								)}
								{data.versionStatus === "custom" && (
									<AlertBlock type="info">
										Traefik runs a custom image, so openhost won't update it.
										Saving Traefik env or port mappings replaces it with the
										official image.
									</AlertBlock>
								)}
								{data.versionStatus === "unknown" && (
									<AlertBlock type="warning">
										Couldn't read a version from the Traefik image{" "}
										<Box variant="code">{data.image}</Box>.
									</AlertBlock>
								)}
								{data.versionStatus === "not-found" && (
									<AlertBlock type="error">
										The dokploy-traefik container was not found on this server.
									</AlertBlock>
								)}
							</>
						)
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};
