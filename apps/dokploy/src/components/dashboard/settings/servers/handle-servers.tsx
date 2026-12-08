import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tabs from "@cloudscape-design/components/tabs";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { ModalFooter } from "~/components/kit/modal-footer";
import {
	RhfInput,
	RhfSelect,
	RhfTextarea,
	RhfToggle,
} from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";
import { ConnectServer, useConnectServer } from "./connect-server";
import { SetupServer } from "./setup-server";

const Schema = z.object({
	name: z.string().min(1, { message: "Name is required" }),
	description: z.string().optional(),
	ipAddress: z.string().min(1, { message: "IP address is required" }),
	port: z.number().optional(),
	username: z.string().optional(),
	sshKeyId: z.string().min(1, { message: "SSH key is required" }),
	serverType: z.enum(["deploy", "build"]).default("deploy"),
	enableDockerCleanup: z.boolean().default(true),
});

type Schema = z.infer<typeof Schema>;

const serverTypeOptions = [
	{ value: "deploy", label: "Deploy server" },
	{ value: "build", label: "Build server" },
];

const PROVIDERS = [
	{
		name: "Hostinger",
		note: "20% discount",
		href: "https://www.hostinger.com/vps-hosting?REFERRALCODE=1SIUMAURICI97",
	},
	{
		name: "American Cloud",
		note: "$20 credits",
		href: "https://app.americancloud.com/register?ref=dokploy",
	},
	{
		name: "DigitalOcean",
		note: "$200 credits",
		href: "https://m.do.co/c/db24efd43f35",
	},
	{
		name: "Hetzner",
		note: "€20 credits",
		href: "https://hetzner.cloud/?ref=vou4fhxJ1W2D",
	},
	{ name: "Vultr", href: "https://www.vultr.com/?ref=9679828" },
	{ name: "Linode", href: "https://www.linode.com/pricing/#compute-shared" },
];

interface Props {
	serverId?: string;
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleServers = ({
	serverId,
	children,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const follow = useFollow();
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [tab, setTab] = useState("command");
	const [setupServerId, setSetupServerId] = useState<string | null>(null);
	const connectSession = useConnectServer();
	const { data: canCreateMoreServers, refetch } =
		api.stripe.canCreateMoreServers.useQuery();

	const { data, refetch: refetchServer } = api.server.one.useQuery(
		{ serverId: serverId || "" },
		{ enabled: !!serverId },
	);
	const { data: sshKeys } = api.sshKey.all.useQuery();
	const { mutateAsync, error, isPending, isError } = serverId
		? api.server.update.useMutation()
		: api.server.create.useMutation();

	const form = useForm({
		defaultValues: {
			description: "",
			name: "",
			ipAddress: "",
			port: 22,
			username: "root",
			sshKeyId: "",
			serverType: "deploy" as "deploy" | "build",
			enableDockerCleanup: true,
		},
		resolver: zodResolver(Schema),
	});

	useEffect(() => {
		form.reset({
			description: data?.description || "",
			name: data?.name || "",
			ipAddress: data?.ipAddress || "",
			port: data?.port || 22,
			username: data?.username || "root",
			sshKeyId: data?.sshKeyId || "",
			serverType: data?.serverType || "deploy",
			enableDockerCleanup: data?.enableDockerCleanup ?? true,
		});
	}, [form, data]);

	useEffect(() => {
		if (isOpen) refetch();
	}, [isOpen, refetch]);

	const serverType = form.watch("serverType");
	const blocked = !canCreateMoreServers && !serverId;

	const onSubmit = form.handleSubmit(async (values) => {
		try {
			await mutateAsync({
				name: values.name,
				description: values.description || "",
				ipAddress: values.ipAddress?.trim() || "",
				port: values.port || 22,
				username: values.username || "root",
				sshKeyId: values.sshKeyId || "",
				serverType: values.serverType || "deploy",
				enableDockerCleanup: values.enableDockerCleanup,
				serverId: serverId || "",
			});
			await utils.server.all.invalidate();
			refetchServer();
			notify("success", {
				header: serverId ? "Server updated" : "Server created",
			});
			setIsOpen(false);
		} catch {
			notify("error", {
				header: serverId
					? "Couldn't update the server"
					: "Couldn't create the server",
			});
		}
	});

	const manualForm = (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				onSubmit();
			}}
		>
			<SpaceBetween size="l">
				{blocked && (
					<AlertBlock type="warning">
						You can't add more servers on your plan.{" "}
						<Link href="/dashboard/settings/billing" onFollow={follow}>
							Upgrade your plan
						</Link>
					</AlertBlock>
				)}
				{isError && <AlertBlock type="error">{error?.message}</AlertBlock>}
				<RhfInput
					control={form.control}
					name="name"
					label="Name"
					placeholder="Hostinger server"
				/>
				<RhfTextarea
					control={form.control}
					name="description"
					label="Description"
					optional
					placeholder="This server is for databases..."
					rows={2}
				/>
				<RhfSelect
					control={form.control}
					name="serverType"
					label="Server type"
					options={serverTypeOptions}
					description={
						serverType === "build"
							? "Dedicated to building applications, offloading that work from deploy servers. Build servers don't appear in deployment options."
							: "Runs your applications, databases and services."
					}
				/>
				<RhfSelect
					control={form.control}
					name="sshKeyId"
					label="SSH key"
					placeholder="Choose an SSH key"
					options={(sshKeys ?? []).map((k) => ({
						value: k.sshKeyId,
						label: k.name,
					}))}
				/>
				<ColumnLayout columns={2}>
					<RhfInput
						control={form.control}
						name="ipAddress"
						label="IP address"
						placeholder="192.168.1.100"
					/>
					<RhfInput
						control={form.control}
						name="port"
						type="number"
						label="Port"
						placeholder="22"
					/>
				</ColumnLayout>
				<RhfInput
					control={form.control}
					name="username"
					label="Username"
					placeholder="root"
					description="Use root or a non-root user with passwordless sudo."
				/>
				<RhfToggle
					control={form.control}
					name="enableDockerCleanup"
					label="Daily Docker cleanup"
					description="Prune unused Docker images daily to keep disk usage in check."
				/>
			</SpaceBetween>
		</form>
	);

	const showFooterSubmit = !!serverId || tab === "manual";

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setIsOpen(true)}>{children}</Trigger>
			) : (
				!serverId &&
				open === undefined && (
					<Button variant="primary" onClick={() => setIsOpen(true)}>
						Add server
					</Button>
				)
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				size="large"
				header={serverId ? "Edit server" : "Add server"}
				footer={
					showFooterSubmit && (
						<ModalFooter
							onCancel={() => setIsOpen(false)}
							primaryLabel={serverId ? "Save" : "Create"}
							onPrimary={onSubmit}
							loading={isPending}
							disabled={blocked}
						/>
					)
				}
			>
				<SpaceBetween size="l">
					{!serverId && (
						<ExpandableSection headerText="Need a server?" variant="footer">
							<SpaceBetween size="xs">
								<Box>
									Any VPS provider works. These are well tested with openhost:
								</Box>
								<ColumnLayout columns={2} variant="text-grid">
									{PROVIDERS.map((p) => (
										<Box key={p.name}>
											<Link external href={p.href}>
												{p.name}
											</Link>
											{p.note && (
												<Box variant="small" display="inline">
													{" "}
													{p.note}
												</Box>
											)}
										</Box>
									))}
								</ColumnLayout>
							</SpaceBetween>
						</ExpandableSection>
					)}
					{serverId ? (
						manualForm
					) : (
						<Tabs
							activeTabId={tab}
							onChange={({ detail }) => setTab(detail.activeTabId)}
							tabs={[
								{
									id: "command",
									label: "Run a command",
									content: (
										<ConnectServer
											session={connectSession}
											onClose={() => setIsOpen(false)}
											onCompleteSetup={(id) => {
												setIsOpen(false);
												setSetupServerId(id);
											}}
										/>
									),
								},
								{ id: "manual", label: "Manual (SSH)", content: manualForm },
							]}
						/>
					)}
				</SpaceBetween>
			</Modal>
			{setupServerId && (
				<SetupServer
					serverId={setupServerId}
					open
					defaultTab="deployments"
					onOpenChange={(next) => {
						if (!next) {
							setSetupServerId(null);
							utils.server.all.invalidate();
						}
					}}
				/>
			)}
		</>
	);
};
