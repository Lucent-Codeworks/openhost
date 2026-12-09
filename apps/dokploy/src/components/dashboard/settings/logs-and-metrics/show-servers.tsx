import Alert from "@cloudscape-design/components/alert";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { telemetryProviderIcons } from "~/components/icons/telemetry-provider-icons";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

type Status = "running" | "not-running" | "stopped" | "unknown";

const STATUS: Record<
	Status,
	{ type: StatusIndicatorProps.Type; label: string }
> = {
	running: { type: "success", label: "Running" },
	"not-running": { type: "warning", label: "Not running" },
	stopped: { type: "stopped", label: "Not deployed" },
	unknown: { type: "error", label: "Unreachable" },
};

export const providerLabel = (provider: { name: string; signals: string[] }) =>
	`${provider.name} (${provider.signals.length === 2 ? "logs and metrics" : provider.signals[0]})`;

export const ShowServers = () => {
	const utils = api.useUtils();
	const [selection, setSelection] = useState<Record<string, string[]>>({});
	const [pendingTarget, setPendingTarget] = useState<string | null>(null);
	const [errors, setErrors] = useState<
		Record<string, { title: string; message: string }>
	>({});

	const { data: providers } = api.telemetryProvider.all.useQuery();
	const { data: targets, isPending } =
		api.telemetryProvider.serverStatus.useQuery(undefined, {
			refetchOnWindowFocus: false,
			staleTime: 30_000,
			trpc: { context: { skipBatch: true } },
		});

	const { mutateAsync: deployOnServer } =
		api.telemetryProvider.deployOnServer.useMutation();
	const { mutateAsync: removeOnServer } =
		api.telemetryProvider.removeOnServer.useMutation();

	const keyOf = (serverId: string | null) => serverId ?? "local";

	// The selection can still hold providers deleted since it was made.
	const idsFor = (serverId: string | null, saved: string[]) => {
		const ids = selection[keyOf(serverId)] ?? saved;
		return providers
			? ids.filter((id) => providers.some((p) => p.telemetryProviderId === id))
			: ids;
	};

	const toggleProvider = (
		serverId: string | null,
		saved: string[],
		telemetryProviderId: string,
	) => {
		const key = keyOf(serverId);
		const current = idsFor(serverId, saved);
		setSelection({
			...selection,
			[key]: current.includes(telemetryProviderId)
				? current.filter((id) => id !== telemetryProviderId)
				: [...current, telemetryProviderId],
		});
	};

	const setError = (
		serverId: string | null,
		error?: { title: string; message: string },
	) =>
		setErrors((prev) => {
			const next = { ...prev };
			if (error) {
				next[keyOf(serverId)] = error;
			} else {
				delete next[keyOf(serverId)];
			}
			return next;
		});

	// The task is still starting right after a deploy, so look again once it had time to come up.
	const refreshStatus = () => {
		utils.telemetryProvider.serverStatus.invalidate();
		setTimeout(() => utils.telemetryProvider.serverStatus.invalidate(), 8_000);
	};

	const handleDeploy = async (serverId: string | null, ids: string[]) => {
		setPendingTarget(keyOf(serverId));
		setError(serverId);
		await deployOnServer({ serverId, providerIds: ids })
			.then(() => {
				notify("success", { header: "Vector agent deployed" });
				refreshStatus();
			})
			.catch((error) => {
				setError(serverId, {
					title: "Deploy failed",
					message:
						error instanceof Error
							? error.message
							: "Failed to deploy the agent",
				});
				refreshStatus();
			})
			.finally(() => setPendingTarget(null));
	};

	const handleRemove = async (serverId: string | null) => {
		setPendingTarget(keyOf(serverId));
		setError(serverId);
		await removeOnServer({ serverId })
			.then(() => {
				notify("success", { header: "Vector agent removed" });
				setSelection((prev) => ({ ...prev, [keyOf(serverId)]: [] }));
				refreshStatus();
			})
			.catch((error) => {
				setError(serverId, {
					title: "Remove failed",
					message:
						error instanceof Error
							? error.message
							: "Failed to remove the agent",
				});
				refreshStatus();
			})
			.finally(() => setPendingTarget(null));
	};

	const hasProviders = (providers?.length ?? 0) > 0;
	const visibleTargets = hasProviders
		? targets
		: targets?.filter(
				(target) =>
					target.telemetryProviderIds.length > 0 ||
					target.status === "running" ||
					target.status === "not-running",
			);

	return (
		<Container
			header={
				<Header
					variant="h2"
					counter={visibleTargets ? `(${visibleTargets.length})` : undefined}
					description="Choose which providers each server ships to, then deploy its Vector agent. A provider receives every signal it sends, and cAdvisor runs next to the agent on 127.0.0.1:4510 when metrics are shipped. Services deployed before logs and metrics was set up need a redeploy to get the labels it uses; until then their logs and container metrics aren't shipped from the openhost server."
				>
					Servers
				</Header>
			}
		>
			{isPending ? (
				<StatusIndicator type="loading">Checking servers</StatusIndicator>
			) : !hasProviders && !visibleTargets?.length ? (
				<Box textAlign="center" color="inherit" padding="l">
					<SpaceBetween size="xxs">
						<b>Nowhere to ship to yet</b>
						<Box variant="p" color="inherit">
							Add a provider before deploying the Vector agent.
						</Box>
					</SpaceBetween>
				</Box>
			) : visibleTargets?.length === 0 ? (
				<Box textAlign="center" color="inherit" padding="l">
					<SpaceBetween size="xxs">
						<b>No servers</b>
						<Box variant="p" color="inherit">
							You don't have any servers yet.
						</Box>
					</SpaceBetween>
				</Box>
			) : (
				<SpaceBetween size="l">
					{visibleTargets?.map((target) => {
						const key = keyOf(target.serverId);
						const saved = target.telemetryProviderIds;
						const ids = idsFor(target.serverId, saved);
						const isBusy = pendingTarget === key;
						const agentDeployed = target.status !== "stopped";
						const hasEnabledSelected = ids.some(
							(id) =>
								providers?.find((p) => p.telemetryProviderId === id)?.enabled,
						);
						const status = STATUS[target.status as Status] ?? STATUS.unknown;
						const error = errors[key];

						return (
							<Container
								key={key}
								header={
									<Header
										variant="h3"
										description={target.ipAddress || undefined}
										actions={
											<SpaceBetween
												direction="horizontal"
												size="xs"
												alignItems="center"
											>
												<StatusIndicator type={status.type}>
													{status.label}
												</StatusIndicator>
												{agentDeployed && (
													<DialogAction
														title="Remove the Vector agent?"
														description="This server stops shipping logs and metrics until you deploy the agent again."
														confirmLabel="Remove"
														onClick={() => handleRemove(target.serverId)}
													>
														<Button loading={isBusy}>Remove</Button>
													</DialogAction>
												)}
												{hasProviders && (
													<Button
														variant="primary"
														loading={isBusy}
														disabled={!hasEnabledSelected}
														onClick={() =>
															void handleDeploy(target.serverId, ids)
														}
													>
														{agentDeployed || saved.length > 0
															? "Redeploy"
															: "Deploy"}
													</Button>
												)}
											</SpaceBetween>
										}
									>
										{target.name}
									</Header>
								}
							>
								<SpaceBetween size="m">
									{hasProviders && (
										<FormField
											label="Providers"
											constraintText={
												ids.length > 0 && !hasEnabledSelected
													? "Every selected provider is disabled, so nothing would ship."
													: undefined
											}
										>
											<SpaceBetween size="xs">
												{providers?.map((provider) => {
													const ProviderIcon =
														telemetryProviderIcons[
															provider.providerType as keyof typeof telemetryProviderIcons
														];
													return (
														<div
															key={provider.telemetryProviderId}
															className="flex flex-row items-center gap-2"
														>
															<Checkbox
																disabled={
																	!provider.enabled &&
																	!ids.includes(provider.telemetryProviderId)
																}
																checked={ids.includes(
																	provider.telemetryProviderId,
																)}
																onChange={() =>
																	toggleProvider(
																		target.serverId,
																		saved,
																		provider.telemetryProviderId,
																	)
																}
															>
																<span className="flex flex-row items-center gap-2">
																	{ProviderIcon && (
																		<ProviderIcon className="size-4 shrink-0" />
																	)}
																	{providerLabel(provider)}
																</span>
															</Checkbox>
															{!provider.enabled && (
																<Badge color="grey">Disabled</Badge>
															)}
														</div>
													);
												})}
											</SpaceBetween>
										</FormField>
									)}
									{error && (
										<Alert
											type="error"
											header={error.title}
											dismissible
											onDismiss={() => setError(target.serverId)}
											action={
												<CopyToClipboard
													textToCopy={error.message}
													copyButtonText="Copy"
													copySuccessText="Error copied"
													copyErrorText="Couldn't copy the error"
												/>
											}
										>
											<div
												className="max-h-48 overflow-auto"
												style={{
													whiteSpace: "pre-wrap",
													wordBreak: "break-all",
												}}
											>
												<Box variant="code">{error.message}</Box>
											</div>
										</Alert>
									)}
								</SpaceBetween>
							</Container>
						);
					})}
				</SpaceBetween>
			)}
		</Container>
	);
};
