import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import {
	RhfInput,
	RhfSelect,
	RhfTextarea,
	RhfToggle,
} from "~/components/kit/rhf";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";

const serverTypeOptions = [
	{ value: "deploy", label: "Deploy server" },
	{ value: "build", label: "Build server" },
];

const Schema = z.object({
	name: z.string().trim().min(1, { message: "Name is required" }).max(100),
	description: z.string().max(200).optional(),
	serverType: z.enum(["deploy", "build"]).default("deploy"),
	enableDockerCleanup: z.boolean().default(true),
	runSetup: z.boolean().default(false),
});

type Schema = z.infer<typeof Schema>;

type PendingCommand = {
	sshKeyId: string;
	command: string;
	expiresAt: number;
	runSetup: boolean;
};

const isExpired = (pending: PendingCommand | null) =>
	!!pending && Date.now() > pending.expiresAt * 1000;

// Lives in HandleServers, not in the dialog, so closing the dialog while the
// command runs keeps polling and keeps the command.
export const useConnectServer = () => {
	const utils = api.useUtils();
	const [pending, setPending] = useState<PendingCommand | null>(null);
	const { data: connected } = api.server.connectStatus.useQuery(
		{ sshKeyId: pending?.sshKeyId ?? "" },
		{
			enabled: !!pending,
			refetchInterval: (query) =>
				query.state.data || isExpired(pending) ? false : 3000,
		},
	);

	useEffect(() => {
		if (connected) {
			notify("success", { header: "Server connected" });
			utils.server.all.invalidate();
			utils.stripe.canCreateMoreServers.invalidate();
			utils.sshKey.all.invalidate();
		}
	}, [connected, utils]);

	return { pending, setPending, connected };
};

interface Props {
	session: ReturnType<typeof useConnectServer>;
	onCompleteSetup: (serverId: string) => void;
	onClose: () => void;
}

export const ConnectServer = ({ session, onCompleteSetup, onClose }: Props) => {
	const { pending, setPending, connected } = session;
	const follow = useFollow();
	const { data: canCreateMoreServers } =
		api.stripe.canCreateMoreServers.useQuery();
	const { mutateAsync, isPending, error, isError } =
		api.server.generateConnectCommand.useMutation();

	const form = useForm({
		defaultValues: {
			name: "",
			description: "",
			serverType: "deploy" as "deploy" | "build",
			enableDockerCleanup: true,
			runSetup: false,
		},
		resolver: zodResolver(Schema),
	});

	const onSubmit = async (data: Schema) => {
		const result = await mutateAsync({
			name: data.name,
			description: data.description || undefined,
			serverType: data.serverType,
			enableDockerCleanup: data.enableDockerCleanup,
		}).catch(() => null);
		if (!result) return;
		setPending({
			sshKeyId: result.sshKeyId,
			expiresAt: result.expiresAt,
			runSetup: data.runSetup,
			command: data.runSetup
				? `curl -fsSL "${window.location.origin}/api/connect/${result.token}?setup=true" | sudo bash`
				: `curl -fsSL ${window.location.origin}/api/connect/${result.token} | sudo bash`,
		});
	};

	const serverType = form.watch("serverType");

	if (pending && connected) {
		return (
			<SpaceBetween size="l">
				<AlertBlock
					type="success"
					header={`${connected.name} is connected (${connected.ipAddress})`}
				>
					{pending.runSetup
						? "openhost is installing Docker, Traefik and the rest of the server requirements. This takes a few minutes."
						: "Complete the setup to install Docker, Traefik and the rest of the server requirements. If the IP address is wrong, fix it with Edit server first."}
				</AlertBlock>
				<Box float="right">
					<SpaceBetween direction="horizontal" size="xs">
						<Button
							variant="link"
							onClick={() => {
								setPending(null);
								onClose();
							}}
						>
							Close
						</Button>
						{!pending.runSetup && (
							<Button
								variant="primary"
								onClick={() => {
									setPending(null);
									onCompleteSetup(connected.serverId);
								}}
							>
								Complete setup
							</Button>
						)}
					</SpaceBetween>
				</Box>
			</SpaceBetween>
		);
	}

	if (pending) {
		return (
			<SpaceBetween size="l">
				<Box>
					Run this command on your server as root. It adds openhost&apos;s SSH
					key and registers the server
					{pending.runSetup ? ", then installs the requirements" : ""}. It works
					once and expires in 1 hour.
				</Box>
				<CopyToClipboard
					variant="inline"
					textToCopy={pending.command}
					copySuccessText="Command copied"
					copyErrorText="Couldn't copy the command"
				/>
				{isExpired(pending) ? (
					<AlertBlock type="warning">
						This command expired. Start over to generate a new one.
					</AlertBlock>
				) : (
					<StatusIndicator type="loading">
						Waiting for your server. This updates by itself when the command
						runs.
					</StatusIndicator>
				)}
				<Button variant="inline-link" onClick={() => setPending(null)}>
					Start over
				</Button>
			</SpaceBetween>
		);
	}

	return (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				form.handleSubmit(onSubmit)();
			}}
		>
			<SpaceBetween size="l">
				{canCreateMoreServers === false && (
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
				<RhfToggle
					control={form.control}
					name="enableDockerCleanup"
					label="Daily Docker cleanup"
					description="Prune unused Docker images daily to keep disk usage in check."
				/>
				<RhfToggle
					control={form.control}
					name="runSetup"
					label="Run the server setup"
					description="Install Docker, Traefik and the rest of the requirements as soon as the server connects."
				/>
				<Box float="right">
					<Button
						variant="primary"
						formAction="submit"
						loading={isPending}
						disabled={!canCreateMoreServers}
					>
						Generate command
					</Button>
				</Box>
			</SpaceBetween>
		</form>
	);
};
