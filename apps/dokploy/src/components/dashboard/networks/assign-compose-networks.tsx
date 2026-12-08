import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Multiselect from "@cloudscape-design/components/multiselect";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Toggle from "@cloudscape-design/components/toggle";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

interface Props {
	composeId: string;
}

const serviceSchema = z.object({
	serviceName: z.string(),
	networkIds: z.array(z.string()),
	detachDokployNetwork: z.boolean(),
	attachDokployNetwork: z.boolean(),
});

const formSchema = z.object({
	services: z.array(serviceSchema),
});

type FormValues = z.infer<typeof formSchema>;

export const AssignComposeNetworks = ({ composeId }: Props) => {
	const [cacheType, setCacheType] = useState<"cache" | "fetch">("cache");

	const { data: compose } = api.compose.one.useQuery({ composeId });
	const {
		data: services,
		isLoading: isLoadingServices,
		error: servicesError,
		refetch: refetchServices,
		isRefetching: isRefetchingServices,
	} = api.compose.loadServices.useQuery(
		{ composeId, type: cacheType },
		{ retry: false },
	);

	const onRetry = () => {
		setCacheType("fetch");
		setTimeout(() => refetchServices(), 0);
	};

	const { data: networks } = api.network.all.useQuery(
		{ serverId: compose?.serverId ?? undefined },
		{ enabled: compose !== undefined },
	);
	const { mutateAsync, isPending } = api.compose.update.useMutation();
	const utils = api.useUtils();

	const form = useForm<FormValues>({
		resolver: zodResolver(formSchema),
		defaultValues: { services: [] },
	});
	const { fields } = useFieldArray({
		control: form.control,
		name: "services",
	});

	useEffect(() => {
		if (!services) return;
		const serviceNetworks = compose?.serviceNetworks ?? [];
		form.reset({
			services: services.map((serviceName) => {
				const config = serviceNetworks.find(
					(s) => s.serviceName === serviceName,
				);
				return {
					serviceName,
					networkIds: config?.networkIds ?? [],
					detachDokployNetwork: config?.detachDokployNetwork ?? false,
					attachDokployNetwork: config?.attachDokployNetwork ?? false,
				};
			}),
		});
	}, [services, compose?.serviceNetworks, form]);

	const allowsBridge = compose?.composeType === "docker-compose";
	const availableNetworks = (networks ?? []).filter(
		(n) => allowsBridge || n.driver === "overlay",
	);

	const onSubmit = async (values: FormValues) => {
		try {
			const serviceNetworks = values.services
				.map((service) =>
					compose?.isolatedDeployment && service.detachDokployNetwork
						? { ...service, attachDokployNetwork: false }
						: service,
				)
				.filter(
					(s) =>
						s.networkIds.length > 0 ||
						s.detachDokployNetwork ||
						s.attachDokployNetwork,
				);
			await mutateAsync({
				composeId,
				serviceNetworks,
			});
			notify("success", {
				header: "Networks updated",
				content: "Redeploy the compose service to apply them.",
			});
			await utils.compose.one.invalidate({ composeId });
		} catch (error) {
			notify("error", {
				header: "Couldn't update the networks",
				content: error instanceof Error ? error.message : "Unknown error",
			});
		}
	};

	const options = availableNetworks.map((n) => ({
		value: n.networkId,
		label: n.name,
		tags: [n.driver],
	}));
	const isolated = !!compose?.isolatedDeployment;
	const rows = fields.map((field, index) => ({ ...field, index }));

	return (
		<Table
			variant="container"
			loading={isLoadingServices}
			loadingText="Loading services"
			items={servicesError ? [] : rows}
			trackBy="id"
			wrapLines
			header={
				<Header
					variant="h2"
					description="Attach Docker networks per service, or detach services from the shared network. Takes effect on the next deploy."
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<Button
								iconName="refresh"
								loading={isRefetchingServices}
								onClick={onRetry}
							>
								Reload services
							</Button>
							<Button
								variant="primary"
								disabled={!form.formState.isDirty}
								loading={isPending}
								onClick={() => form.handleSubmit(onSubmit)()}
							>
								Save
							</Button>
						</SpaceBetween>
					}
				>
					Networks
				</Header>
			}
			empty={
				servicesError ? (
					<Alert type="error">
						Couldn't load the compose services. If this compose service was just
						created from a template, it hasn't been cloned yet. Reload services
						to clone the repository and read them.
					</Alert>
				) : (
					<Box textAlign="center" color="inherit">
						No services in this compose file.
					</Box>
				)
			}
			columnDefinitions={[
				{
					id: "service",
					header: "Service",
					isRowHeader: true,
					cell: (row) => row.serviceName,
				},
				{
					id: "detach",
					header: "Detach from shared network",
					cell: (row) => (
						<DetachToggle
							control={form.control}
							index={row.index}
							isolated={isolated}
						/>
					),
				},
				...(isolated
					? []
					: [
							{
								id: "attach",
								header: "Shared network without a domain",
								cell: (row: (typeof rows)[number]) => (
									<AttachToggle control={form.control} index={row.index} />
								),
							},
						]),
				{
					id: "networks",
					header: "Networks",
					minWidth: 240,
					cell: (row) => (
						<Controller
							control={form.control}
							name={`services.${row.index}.networkIds`}
							render={({ field }) => (
								<Multiselect
									selectedOptions={options.filter((o) =>
										field.value.includes(o.value),
									)}
									onChange={({ detail }) =>
										field.onChange(
											detail.selectedOptions.map((o) => o.value ?? ""),
										)
									}
									options={options}
									filteringType="auto"
									placeholder="Choose networks"
									empty="No networks on this server"
									expandToViewport
									ariaLabel={`Networks for ${row.serviceName}`}
								/>
							)}
						/>
					),
				},
			]}
		/>
	);
};

type Control = ReturnType<typeof useForm<FormValues>>["control"];

const DetachToggle = ({
	control,
	index,
	isolated,
}: {
	control: Control;
	index: number;
	isolated: boolean;
}) => {
	const attached = useWatch({
		control,
		name: `services.${index}.attachDokployNetwork`,
	});
	return (
		<Controller
			control={control}
			name={`services.${index}.detachDokployNetwork`}
			render={({ field }) => (
				<Toggle
					checked={field.value}
					disabled={attached && !isolated}
					onChange={({ detail }) => field.onChange(detail.checked)}
					ariaLabel="Detach from the shared network"
				/>
			)}
		/>
	);
};

const AttachToggle = ({
	control,
	index,
}: {
	control: Control;
	index: number;
}) => {
	const detached = useWatch({
		control,
		name: `services.${index}.detachDokployNetwork`,
	});
	return (
		<Controller
			control={control}
			name={`services.${index}.attachDokployNetwork`}
			render={({ field }) => (
				<Toggle
					checked={field.value}
					disabled={detached}
					onChange={({ detail }) => field.onChange(detail.checked)}
					ariaLabel="Attach to the shared network without a domain"
				/>
			)}
		/>
	);
};
