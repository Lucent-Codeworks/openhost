import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Multiselect from "@cloudscape-design/components/multiselect";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Toggle from "@cloudscape-design/components/toggle";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

type ServiceType =
	| "application"
	| "postgres"
	| "mysql"
	| "mariadb"
	| "mongo"
	| "redis"
	| "libsql";

interface Props {
	id: string;
	type: ServiceType;
}

export const AssignNetworks = ({ id, type }: Props) => {
	const [selected, setSelected] = useState<string[]>([]);
	const [detached, setDetached] = useState(false);

	const {
		service,
		serverId,
		networkIds,
		detachDokployNetwork,
		updateAsync,
		isUpdating,
		refetch,
	} = useServiceNetworks(id, type);

	const { data: networks, isLoading: isLoadingNetworks } =
		api.network.all.useQuery(
			{ serverId: serverId ?? undefined },
			{ enabled: service !== undefined },
		);

	const { data: applicationDomains } = api.domain.byApplicationId.useQuery(
		{ applicationId: id },
		{ enabled: type === "application" },
	);
	const hasDomains = (applicationDomains?.length ?? 0) > 0;

	useEffect(() => {
		setSelected(networkIds ?? []);
		setDetached(detachDokployNetwork ?? false);
	}, [networkIds, detachDokployNetwork]);

	const options = (networks ?? [])
		.filter((n) => n.driver === "overlay")
		.map((n) => ({ value: n.networkId, label: n.name, tags: [n.driver] }));
	const isDirty =
		selected.length !== (networkIds?.length ?? 0) ||
		selected.some((networkId) => !networkIds?.includes(networkId)) ||
		detached !== detachDokployNetwork;

	const onSave = async () => {
		try {
			await updateAsync({
				networkIds: selected,
				detachDokployNetwork: detached,
			});
			notify("success", {
				header: "Networks updated",
				content: "Redeploy the service to apply them.",
			});
			await refetch();
		} catch (error) {
			notify("error", {
				header: "Couldn't update the networks",
				content: error instanceof Error ? error.message : "Unknown error",
			});
		}
	};

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Attach more Docker networks so this service can reach services on them. Takes effect on the next deploy."
					actions={
						<Button
							variant="primary"
							disabled={!isDirty}
							loading={isUpdating}
							onClick={onSave}
						>
							Save
						</Button>
					}
				>
					Networks
				</Header>
			}
		>
			<SpaceBetween size="m">
				<Toggle
					checked={detached}
					onChange={({ detail }) => setDetached(detail.checked)}
					description={
						<>
							The service joins the shared{" "}
							<Box variant="code">dokploy-network</Box> by default. Detach it to
							keep it reachable only through the networks below.
						</>
					}
				>
					Detach from the shared network
				</Toggle>
				{detached && hasDomains && (
					<Alert type="warning">
						This service has domains. Detaching it from the shared network
						breaks Traefik routing, and its domains stop working.
					</Alert>
				)}
				{detached && !hasDomains && selected.length === 0 && (
					<Alert type="warning">
						With no other network attached the service would be unreachable, so
						it stays on the shared network until you attach one below.
					</Alert>
				)}
				<FormField
					label="Attached networks"
					description="Overlay networks on this service's server."
					stretch
				>
					<Multiselect
						selectedOptions={options.filter((o) => selected.includes(o.value))}
						onChange={({ detail }) =>
							setSelected(detail.selectedOptions.map((o) => o.value ?? ""))
						}
						options={options}
						filteringType="auto"
						placeholder="Choose networks"
						statusType={isLoadingNetworks ? "loading" : "finished"}
						loadingText="Loading networks"
						empty="No overlay networks on this server"
					/>
				</FormField>
			</SpaceBetween>
		</Container>
	);
};

// Maps a service type to its one-query and update-mutation, normalizing the
// per-type id field name and the networkIds field.
const useServiceNetworks = (id: string, type: ServiceType) => {
	const application = api.application.one.useQuery(
		{ applicationId: id },
		{ enabled: type === "application" },
	);
	const postgres = api.postgres.one.useQuery(
		{ postgresId: id },
		{ enabled: type === "postgres" },
	);
	const mysql = api.mysql.one.useQuery(
		{ mysqlId: id },
		{ enabled: type === "mysql" },
	);
	const mariadb = api.mariadb.one.useQuery(
		{ mariadbId: id },
		{ enabled: type === "mariadb" },
	);
	const mongo = api.mongo.one.useQuery(
		{ mongoId: id },
		{ enabled: type === "mongo" },
	);
	const redis = api.redis.one.useQuery(
		{ redisId: id },
		{ enabled: type === "redis" },
	);
	const libsql = api.libsql.one.useQuery(
		{ libsqlId: id },
		{ enabled: type === "libsql" },
	);
	const applicationUpdate = api.application.update.useMutation();
	const postgresUpdate = api.postgres.update.useMutation();
	const mysqlUpdate = api.mysql.update.useMutation();
	const mariadbUpdate = api.mariadb.update.useMutation();
	const mongoUpdate = api.mongo.update.useMutation();
	const redisUpdate = api.redis.update.useMutation();
	const libsqlUpdate = api.libsql.update.useMutation();

	const map = {
		application: {
			query: application,
			mutation: applicationUpdate,
			save: (payload: SavePayload) =>
				applicationUpdate.mutateAsync({ applicationId: id, ...payload }),
		},
		postgres: {
			query: postgres,
			mutation: postgresUpdate,
			save: (payload: SavePayload) =>
				postgresUpdate.mutateAsync({ postgresId: id, ...payload }),
		},
		mysql: {
			query: mysql,
			mutation: mysqlUpdate,
			save: (payload: SavePayload) =>
				mysqlUpdate.mutateAsync({ mysqlId: id, ...payload }),
		},
		mariadb: {
			query: mariadb,
			mutation: mariadbUpdate,
			save: (payload: SavePayload) =>
				mariadbUpdate.mutateAsync({ mariadbId: id, ...payload }),
		},
		mongo: {
			query: mongo,
			mutation: mongoUpdate,
			save: (payload: SavePayload) =>
				mongoUpdate.mutateAsync({ mongoId: id, ...payload }),
		},
		redis: {
			query: redis,
			mutation: redisUpdate,
			save: (payload: SavePayload) =>
				redisUpdate.mutateAsync({ redisId: id, ...payload }),
		},
		libsql: {
			query: libsql,
			mutation: libsqlUpdate,
			save: (payload: SavePayload) =>
				libsqlUpdate.mutateAsync({ libsqlId: id, ...payload }),
		},
	}[type];

	const service = map.query.data;

	return {
		service,
		serverId: service?.serverId ?? null,
		networkIds: service?.networkIds ?? [],
		detachDokployNetwork: service?.detachDokployNetwork ?? false,
		updateAsync: map.save,
		isUpdating: map.mutation.isPending,
		refetch: map.query.refetch,
	};
};

type SavePayload = {
	networkIds: string[];
	detachDokployNetwork: boolean;
};
