import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect } from "~/components/kit/rhf";
import { api } from "~/utils/api";

const LOCAL = "local";

const schema = z
	.object({
		registryName: z.string().min(1, "Name is required"),
		registryUrl: z
			.string()
			.trim()
			.min(1, "Domain is required")
			.regex(
				/^(?=.{1,253}$)([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/,
				"Enter a domain name such as registry.example.com",
			),
		username: z
			.string()
			.trim()
			.min(1, "Username is required")
			.regex(
				/^[a-zA-Z0-9._-]+$/,
				"Use letters, numbers, dots, dashes or underscores",
			),
		password: z.string(),
		imagePrefix: z.string(),
		swarm: z.string().min(1, "Choose a swarm"),
		nodeId: z.string().min(1, "Choose a node"),
		isEditing: z.boolean(),
	})
	.refine((d) => d.isEditing || d.password.length >= 8, {
		message: "Use at least 8 characters",
		path: ["password"],
	})
	.refine((d) => !d.isEditing || !d.password || d.password.length >= 8, {
		message: "Use at least 8 characters",
		path: ["password"],
	});

type FormValues = z.infer<typeof schema>;

interface Props {
	registryId?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const HandleSelfHostedRegistry = ({
	registryId,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const isEditing = !!registryId;
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: servers } = api.server.withSSHKey.useQuery();
	const { data: existing } = api.registry.one.useQuery(
		{ registryId: registryId ?? "" },
		{ enabled: isEditing },
	);
	const create = api.registry.createSelfHosted.useMutation();
	const update = api.registry.updateSelfHosted.useMutation();
	const mutation = isEditing ? update : create;
	const test = api.registry.testRegistryById.useMutation();

	const form = useForm<FormValues>({
		defaultValues: {
			registryName: "",
			registryUrl: "",
			username: "",
			password: "",
			imagePrefix: "",
			swarm: isCloud ? "" : LOCAL,
			nodeId: "",
			isEditing,
		},
		resolver: zodResolver(schema),
	});

	useEffect(() => {
		if (!open) return;
		if (existing) {
			form.reset({
				registryName: existing.registryName,
				registryUrl: existing.registryUrl,
				username: existing.username,
				password: "",
				imagePrefix: existing.imagePrefix ?? "",
				swarm: existing.swarmServerId ?? LOCAL,
				nodeId: existing.swarmNodeId ?? "",
				isEditing: true,
			});
		} else if (!isEditing) {
			form.reset({
				registryName: "",
				registryUrl: "",
				username: "",
				password: "",
				imagePrefix: "",
				swarm: isCloud ? "" : LOCAL,
				nodeId: "",
				isEditing: false,
			});
		}
		mutation.reset();
		test.reset();
	}, [open, existing, isEditing, isCloud]);

	const swarm = form.watch("swarm");
	const swarmServerId = swarm && swarm !== LOCAL ? swarm : undefined;
	const nodes = api.cluster.getNodes.useQuery(
		{ serverId: swarmServerId },
		{ enabled: open && !!swarm },
	);

	const swarmOptions = useMemo(
		() => [
			...(isCloud
				? []
				: [
						{
							value: LOCAL,
							label: "openhost host",
							description: "This server's swarm",
						},
					]),
			...(servers ?? []).map((s) => ({
				value: s.serverId,
				label: s.name,
				description: s.ipAddress,
			})),
		],
		[isCloud, servers],
	);

	const nodeOptions = useMemo(
		() =>
			(nodes.data ?? []).map((n) => ({
				value: n.ID ?? "",
				label: n.Description?.Hostname ?? n.ID ?? "",
				description: n.Status?.Addr,
				tags: [
					n.ManagerStatus?.Leader ? "manager (leader)" : n.Spec?.Role,
					n.Status?.State,
				].filter((t): t is string => !!t),
				disabled: n.Status?.State !== "ready",
			})),
		[nodes.data],
	);

	const swarmLabel =
		swarmOptions.find((o) => o.value === swarm)?.label ?? "Unknown server";
	const nodeLabel =
		nodeOptions.find((o) => o.value === form.watch("nodeId"))?.label ??
		existing?.swarmNodeId ??
		"-";

	const onSubmit = async (data: FormValues) => {
		try {
			const result = isEditing
				? await update.mutateAsync({
						registryId,
						registryName: data.registryName,
						registryUrl: data.registryUrl,
						username: data.username,
						imagePrefix: data.imagePrefix || null,
						...(data.password ? { password: data.password } : {}),
					})
				: await create.mutateAsync({
						registryName: data.registryName,
						registryUrl: data.registryUrl,
						username: data.username,
						password: data.password,
						imagePrefix: data.imagePrefix || null,
						swarmServerId: data.swarm === LOCAL ? null : data.swarm,
						swarmNodeId: data.nodeId,
					});
			await utils.registry.all.invalidate();
			if (registryId) {
				await utils.registry.selfHostedStatus.invalidate({ registryId });
			}
			notify("success", {
				header: isEditing ? "Registry updated" : "Registry deployed",
			});
			if (result.loginWarning) {
				notify("warning", {
					header: "The registry isn't reachable yet",
					content:
						"openhost couldn't log in to it yet. It can take a minute to start and get a certificate. Make sure the domain points at the swarm manager, then use Test connection under Edit.",
				});
			}
			onOpenChange(false);
		} catch {
			// The error is shown in the modal.
		}
	};

	const c = form.control;

	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			size="large"
			header={
				isEditing ? "Edit self-hosted registry" : "Deploy registry in swarm"
			}
			footer={
				<ModalFooter
					onCancel={() => onOpenChange(false)}
					primaryLabel={isEditing ? "Save" : "Deploy"}
					onPrimary={form.handleSubmit(onSubmit)}
					loading={form.formState.isSubmitting}
					extra={
						isEditing && (
							<Button
								loading={test.isPending}
								onClick={() =>
									test
										.mutateAsync({
											registryId,
											...(existing?.swarmServerId && {
												serverId: existing.swarmServerId,
											}),
										})
										.then(() =>
											notify("success", {
												header: "Registry connection works",
											}),
										)
										.catch(() => {})
								}
							>
								Test connection
							</Button>
						)
					}
				/>
			}
		>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					form.handleSubmit(onSubmit)();
				}}
			>
				<SpaceBetween size="l">
					{mutation.isError && (
						<Alert type="error">{mutation.error?.message}</Alert>
					)}
					{test.isError && (
						<Alert type="error" header="Couldn't log in to the registry">
							{test.error?.message}
						</Alert>
					)}
					{!isEditing && (
						<Box variant="p" color="text-body-secondary">
							Runs a private Docker registry as a swarm service on the node you
							choose, with images stored in a volume on that node. Traefik
							serves it over HTTPS on the domain below, so point that domain's
							DNS at the swarm's manager before deploying.
						</Box>
					)}
					{isEditing ? (
						<KeyValuePairs
							columns={2}
							items={[
								{ label: "Swarm", value: swarmLabel },
								{ label: "Node", value: nodeLabel },
							]}
						/>
					) : (
						<ColumnLayout columns={2}>
							<RhfSelect
								control={c}
								name="swarm"
								label="Swarm"
								description="The cluster the registry joins."
								placeholder="Choose a swarm"
								options={swarmOptions}
							/>
							<RhfSelect
								control={c}
								name="nodeId"
								label="Node"
								description="Images are stored on this node. It can't be changed later."
								placeholder="Choose a node"
								options={nodeOptions}
								statusType={nodes.isFetching ? "loading" : "finished"}
								empty="No nodes found in this swarm"
								filtering
							/>
						</ColumnLayout>
					)}
					<ColumnLayout columns={2}>
						<RhfInput
							control={c}
							name="registryName"
							label="Name"
							placeholder="Swarm registry"
						/>
						<RhfInput
							control={c}
							name="registryUrl"
							label="Domain"
							placeholder="registry.example.com"
							description="Hostname only. A Let's Encrypt certificate is issued for it."
						/>
						<RhfInput control={c} name="username" label="Username" />
						<RhfInput
							control={c}
							name="password"
							type="password"
							label="Password"
							optional={isEditing}
							description={
								isEditing
									? "Leave blank to keep the current password."
									: "At least 8 characters."
							}
						/>
						<RhfInput
							control={c}
							name="imagePrefix"
							label="Image prefix"
							optional
						/>
					</ColumnLayout>
				</SpaceBetween>
			</form>
		</Modal>
	);
};
