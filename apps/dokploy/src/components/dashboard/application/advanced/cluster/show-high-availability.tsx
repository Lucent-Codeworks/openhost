import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import Toggle from "@cloudscape-design/components/toggle";
import { useEffect, useRef, useState } from "react";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

interface Props {
	applicationId: string;
}

export const ShowHighAvailability = ({ applicationId }: Props) => {
	const utils = api.useUtils();
	const [workersOnlyDraft, setWorkersOnlyDraft] = useState<boolean>();
	const { data, refetch } = api.application.highAvailabilityStatus.useQuery(
		{ applicationId, workersOnly: workersOnlyDraft },
		{ enabled: !!applicationId, placeholderData: (previous) => previous },
	);
	// The settings forms on this page only refresh application.one, so follow
	// it to re-run the checks after a health check, port or mount changes.
	const { dataUpdatedAt } = api.application.one.useQuery({ applicationId });
	const lastUpdatedAt = useRef(dataUpdatedAt);
	useEffect(() => {
		if (dataUpdatedAt === lastUpdatedAt.current) return;
		lastUpdatedAt.current = dataUpdatedAt;
		refetch();
	}, [dataUpdatedAt, refetch]);
	const replicas = api.application.highAvailabilityReplicas.useQuery(
		{ applicationId },
		{ enabled: !!data?.enabled, refetchInterval: 10_000 },
	);
	const { mutateAsync, isPending } =
		api.application.setHighAvailability.useMutation();
	const rebalance = api.application.rebalanceHighAvailability.useMutation();

	const workersOnly = workersOnlyDraft ?? data?.workersOnly ?? false;

	const save = async (enabled: boolean, nextWorkersOnly: boolean) => {
		await mutateAsync({ applicationId, enabled, workersOnly: nextWorkersOnly })
			.then(async () => {
				notify("success", {
					header: enabled
						? "High availability saved"
						: "High availability disabled",
					content: "Redeploy to apply it.",
				});
				setWorkersOnlyDraft(undefined);
				await Promise.all([
					refetch(),
					utils.application.one.invalidate({ applicationId }),
				]);
			})
			.catch((error) => {
				notify("error", {
					header: "Error saving high availability",
					content: error.message,
				});
			});
	};

	const onRebalance = async () => {
		await rebalance
			.mutateAsync({ applicationId })
			.then(async () => {
				notify("success", { header: "Rebalancing replicas, one at a time" });
				await replicas.refetch();
			})
			.catch((error) => {
				notify("error", {
					header: "Error rebalancing",
					content: error.message,
				});
			});
	};

	const onWorkersOnlyChange = async (checked: boolean) => {
		if (data?.enabled) {
			await save(true, checked);
			return;
		}
		setWorkersOnlyDraft(checked);
	};

	const health = replicas.data?.health;

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Run at least 2 replicas spread across swarm nodes, with rolling updates and automatic rollback. For stateless applications only."
					info={
						data &&
						(data.enabled ? (
							<StatusIndicator type="success">Enabled</StatusIndicator>
						) : (
							<StatusIndicator type="stopped">Disabled</StatusIndicator>
						))
					}
					actions={
						data &&
						(data.enabled ? (
							<Button loading={isPending} onClick={() => save(false, false)}>
								Disable
							</Button>
						) : (
							<Button
								variant="primary"
								loading={isPending}
								disabled={!data.canEnable}
								onClick={() => save(true, workersOnly)}
							>
								Enable
							</Button>
						))
					}
				>
					High availability
				</Header>
			}
		>
			<SpaceBetween size="l">
				<FormField description="All traffic enters through Traefik on the manager. Keeping replicas off the manager leaves its CPU and network for routing. Needs at least 2 workers.">
					<Toggle
						checked={workersOnly}
						disabled={!data || isPending}
						onChange={({ detail }) => onWorkersOnlyChange(detail.checked)}
					>
						Run replicas only on worker nodes
					</Toggle>
				</FormField>
				{data ? (
					<SpaceBetween size="xxs">
						{data.checks.map((check) => (
							<StatusIndicator
								key={check.id}
								type={check.ok ? "success" : "error"}
							>
								{check.message}
							</StatusIndicator>
						))}
					</SpaceBetween>
				) : (
					<StatusIndicator type="loading">
						Checking requirements
					</StatusIndicator>
				)}
				{data?.enabled && (
					<SpaceBetween size="s">
						{health?.degraded && (
							<Alert
								type="warning"
								action={
									health.canRebalance && (
										<Button loading={rebalance.isPending} onClick={onRebalance}>
											Rebalance
										</Button>
									)
								}
							>
								{health.degraded}
							</Alert>
						)}
						<Table
							variant="embedded"
							loading={!replicas.data}
							loadingText="Loading replicas"
							items={replicas.data?.tasks ?? []}
							header={
								<Header
									variant="h3"
									counter={
										health
											? `(${health.running}/${data.replicas} running)`
											: undefined
									}
									info={
										health &&
										(health.degraded ? (
											<StatusIndicator type="error">Degraded</StatusIndicator>
										) : (
											<StatusIndicator type="success">Healthy</StatusIndicator>
										))
									}
								>
									Replicas
								</Header>
							}
							columnDefinitions={[
								{ id: "node", header: "Node", cell: (t) => t.node },
								{ id: "state", header: "State", cell: (t) => t.state },
							]}
							empty={<Box color="text-body-secondary">No replicas running</Box>}
						/>
						<Box variant="small" color="text-body-secondary">
							Protects against an application or worker node going down. Traefik
							runs on the manager node, so if the manager goes down, traffic
							stops.
						</Box>
					</SpaceBetween>
				)}
			</SpaceBetween>
		</Container>
	);
};
