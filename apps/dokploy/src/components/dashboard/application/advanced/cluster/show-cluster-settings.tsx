import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { RhfInput, RhfSelect } from "~/components/kit/rhf";
import { api } from "~/utils/api";
import { AddSwarmSettings } from "./modify-swarm-settings";

interface Props {
	id: string;
	type: "application" | "mariadb" | "mongo" | "mysql" | "postgres" | "redis";
}

const AddRedirectSchema = z.object({
	replicas: z.number().min(1, "Replicas must be at least 1"),
	registryId: z.string().optional(),
});

type AddCommand = z.infer<typeof AddRedirectSchema>;

export const ShowClusterSettings = ({ id, type }: Props) => {
	const queryMap = {
		application: () =>
			api.application.one.useQuery({ applicationId: id }, { enabled: !!id }),
		mariadb: () =>
			api.mariadb.one.useQuery({ mariadbId: id }, { enabled: !!id }),
		mongo: () => api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id }),
		mysql: () => api.mysql.one.useQuery({ mysqlId: id }, { enabled: !!id }),
		postgres: () =>
			api.postgres.one.useQuery({ postgresId: id }, { enabled: !!id }),
		redis: () => api.redis.one.useQuery({ redisId: id }, { enabled: !!id }),
	};
	const { data, refetch } = queryMap[type]
		? queryMap[type]()
		: api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id });
	const { data: registries } = api.registry.all.useQuery();
	const onFollow = useFollow();

	const mutationMap = {
		application: () => api.application.update.useMutation(),
		libsql: () => api.libsql.update.useMutation(),
		mariadb: () => api.mariadb.update.useMutation(),
		mongo: () => api.mongo.update.useMutation(),
		mysql: () => api.mysql.update.useMutation(),
		postgres: () => api.postgres.update.useMutation(),
		redis: () => api.redis.update.useMutation(),
	};

	const { mutateAsync, isPending, error } = mutationMap[type]
		? mutationMap[type]()
		: api.mongo.update.useMutation();

	const form = useForm<AddCommand>({
		defaultValues: {
			...(type === "application" && data && "registryId" in data
				? {
						registryId: data?.registryId || "",
					}
				: {}),
			replicas: data?.replicas || 1,
		},
		resolver: zodResolver(AddRedirectSchema),
	});

	const savedReplicas = data?.replicas;
	const savedRegistryId =
		data && "registryId" in data ? data.registryId : undefined;

	// Not on the whole `data`: the page polls it and a reset would wipe unsaved edits
	useEffect(() => {
		if (savedReplicas === undefined) return;
		form.reset({
			...(type === "application" ? { registryId: savedRegistryId || "" } : {}),
			replicas: savedReplicas || 1,
		});
	}, [form, id, type, savedReplicas, savedRegistryId]);

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await mutateAsync({
				applicationId: id || "",
				mariadbId: id || "",
				mongoId: id || "",
				mysqlId: id || "",
				postgresId: id || "",
				redisId: id || "",
				...(type === "application"
					? {
							registryId:
								data?.registryId === "none" || !data?.registryId
									? null
									: data?.registryId,
						}
					: {}),
				replicas: data?.replicas,
			});
			notify("success", { header: "Updated the cluster settings" });
			await refetch();
		} catch {
			// The mutation error is shown in the form.
		}
	});

	const registryOptions = [
		...(registries ?? []).map((registry) => ({
			value: registry.registryId,
			label: registry.registryName,
		})),
		{ value: "none", label: "None" },
	];

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Modify swarm settings for the service."
					actions={<AddSwarmSettings id={id} type={type} />}
				>
					Cluster settings
				</Header>
			}
		>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void onSubmit();
				}}
			>
				<SpaceBetween size="l">
					<Alert type="info">
						Redeploy after changing the cluster settings to apply them.
					</Alert>
					{error && (
						<Alert type="error" header="Couldn't update the cluster settings">
							{error.message}
						</Alert>
					)}
					<RhfInput
						control={form.control}
						name="replicas"
						label="Replicas"
						type="number"
						placeholder="1"
					/>
					{type === "application" &&
						(registries && registries.length === 0 ? (
							<Box textAlign="center" color="text-body-secondary" padding="l">
								<Box variant="strong" color="inherit">
									No registries
								</Box>
								<Box variant="p" color="inherit">
									To use cluster features, configure at least one registry
									first in{" "}
									<Link
										href="/dashboard/docker?tab=swarm&subtab=nodes"
										onFollow={onFollow}
									>
										Settings
									</Link>
									.
								</Box>
							</Box>
						) : (
							<RhfSelect
								control={form.control}
								name="registryId"
								label="Registry"
								description={`${registries?.length ?? 0} registries available.`}
								options={registryOptions}
								placeholder="Choose a registry"
								filtering
							/>
						))}
					<Box float="right">
						<Button variant="primary" loading={isPending}>
							Save
						</Button>
					</Box>
				</SpaceBetween>
			</form>
		</Container>
	);
};
