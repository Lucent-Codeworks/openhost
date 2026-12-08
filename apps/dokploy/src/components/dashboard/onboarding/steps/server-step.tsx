import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { StatusIndicator } from "~/components/console/status-indicator";
import { RhfInput } from "~/components/kit/rhf";
import { api } from "~/utils/api";
import { ScreenHeading } from "../cloud/screen-heading";

const schema = z.object({
	name: z.string().min(1, "Name is required"),
	ipAddress: z
		.string()
		.min(1, "IP address is required")
		.refine((value) => !/\s/.test(value), "IP address cannot contain spaces"),
});

type Schema = z.infer<typeof schema>;

interface Props {
	onNext: () => void;
	/** Uses a plain heading, for callers such as the post-checkout welcome modal. */
	plainTitle?: boolean;
}

const CheckRow = ({ label, ok }: { label: string; ok?: boolean }) => (
	<StatusIndicator type={ok ? "success" : "pending"}>{label}</StatusIndicator>
);

export const ServerStep = ({ onNext, plainTitle }: Props) => {
	const { data: sshKeys, refetch: refetchSSHKeys } = api.sshKey.all.useQuery();
	const generateSSHKey = api.sshKey.generate.useMutation();
	const createSSHKey = api.sshKey.create.useMutation();
	const hasCreatedKey = useRef(false);

	const cloudSSHKey = sshKeys?.find(
		(sshKey) => sshKey.name === "dokploy-onboarding-ssh-key",
	);

	useEffect(() => {
		const ensureKey = async () => {
			if (!sshKeys || cloudSSHKey || hasCreatedKey.current) return;
			hasCreatedKey.current = true;
			try {
				const keys = await generateSSHKey.mutateAsync({ type: "rsa" });
				await createSSHKey.mutateAsync({
					name: "dokploy-onboarding-ssh-key",
					description: "Used during onboarding",
					privateKey: keys.privateKey,
					publicKey: keys.publicKey,
					organizationId: "",
				});
				await refetchSSHKeys();
			} catch {
				hasCreatedKey.current = false;
			}
		};
		ensureKey();
	}, [sshKeys]);

	const { data: existingServers } = api.server.all.useQuery();
	const [createdServerId, setCreatedServerId] = useState<string | null>(null);

	useEffect(() => {
		if (!createdServerId && existingServers && existingServers.length > 0) {
			setCreatedServerId(existingServers[0]!.serverId);
		}
	}, [existingServers, createdServerId]);

	const { data: canCreateMoreServers } =
		api.stripe.canCreateMoreServers.useQuery();
	const { mutateAsync: createServer, isPending: isCreating } =
		api.server.create.useMutation();
	const checkIsReady = (validation?: {
		docker?: { enabled?: boolean };
		isDokployNetworkInstalled?: boolean;
	}) =>
		!!validation?.docker?.enabled && !!validation?.isDokployNetworkInstalled;

	const {
		data: validation,
		refetch: refetchValidation,
		isFetching: isValidating,
	} = api.server.validate.useQuery(
		{ serverId: createdServerId ?? "" },
		{
			enabled: !!createdServerId,
			refetchInterval: (query) =>
				checkIsReady(query.state.data) ? false : 5000,
		},
	);
	const isReady = checkIsReady(validation);

	const [isSettingUp, setIsSettingUp] = useState(false);
	const hasStartedSetup = useRef(false);

	useEffect(() => {
		if (createdServerId && !hasStartedSetup.current && !isReady) {
			hasStartedSetup.current = true;
			setIsSettingUp(true);
		}
	}, [createdServerId, isReady]);

	useEffect(() => {
		if (!isSettingUp) return;
		const timeout = setTimeout(() => {
			setIsSettingUp(false);
			notify("error", {
				header: "Setup is taking too long",
				content: "Check the server is reachable, then try again.",
			});
		}, 120_000);
		return () => clearTimeout(timeout);
	}, [isSettingUp]);

	api.server.setupWithLogs.useSubscription(
		{ serverId: createdServerId ?? "" },
		{
			enabled: !!createdServerId && isSettingUp,
			onData(log) {
				if (typeof log === "string" && log.includes("Setup Server:")) {
					setIsSettingUp(false);
					refetchValidation();
				}
			},
			onError(error) {
				setIsSettingUp(false);
				notify("error", { header: "Couldn't set up the server" });
				console.error(error);
			},
		},
	);

	const form = useForm<Schema>({
		defaultValues: { name: "My First Server", ipAddress: "" },
		resolver: zodResolver(schema),
	});

	const onSubmit = async (data: Schema) => {
		if (!cloudSSHKey) {
			notify("info", {
				header: "Still generating your SSH key",
				content: "Try again in a moment.",
			});
			return;
		}
		try {
			const server = await createServer({
				name: data.name,
				description: "",
				ipAddress: data.ipAddress.trim(),
				port: 22,
				username: "root",
				sshKeyId: cloudSSHKey.sshKeyId,
				serverType: "deploy",
				enableDockerCleanup: false,
			});
			setCreatedServerId(server.serverId);
		} catch (error) {
			notify("error", {
				header: "Couldn't connect the server",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	const authorizeCommand = cloudSSHKey
		? `echo "${cloudSSHKey.publicKey}" >> ~/.ssh/authorized_keys`
		: "";
	const description =
		"openhost deploys to servers you own. Get one from any VPS provider (Hetzner, DigitalOcean, Hostinger…) and paste its IP below.";

	return (
		<SpaceBetween size="xl">
			{plainTitle ? (
				<Header variant="h2" description={description}>
					Connect a server
				</Header>
			) : (
				<ScreenHeading eyebrow="Infrastructure" title="Connect a server.">
					{description}
				</ScreenHeading>
			)}
			<Alert type="info" header="Requirements">
				Your server should have at least 1 GB of RAM and 30 GB of disk space.
			</Alert>

			{!createdServerId ? (
				<form onSubmit={form.handleSubmit(onSubmit)}>
					<Form
						actions={
							<Button
								variant="primary"
								formAction="submit"
								loading={isCreating}
								disabled={!cloudSSHKey || canCreateMoreServers === false}
							>
								Connect server
							</Button>
						}
					>
						<SpaceBetween size="l">
							{canCreateMoreServers === false && (
								<Alert type="warning">
									You'll need a plan before connecting a server. Go back to the
									"Pick a plan" step.
								</Alert>
							)}
							<FormField
								label="1. Authorize openhost on your server"
								description="Run this command on the server as root."
								stretch
							>
								{cloudSSHKey ? (
									<CopyToClipboard
										variant="inline"
										textToCopy={authorizeCommand}
										copySuccessText="Command copied"
										copyErrorText="Couldn't copy the command"
									/>
								) : (
									<StatusIndicator type="loading">
										Generating an SSH key
									</StatusIndicator>
								)}
							</FormField>
							<RhfInput
								control={form.control}
								name="ipAddress"
								label="2. IP address"
								placeholder="192.168.1.100"
							/>
							<RhfInput
								control={form.control}
								name="name"
								label="Server name"
								placeholder="My First Server"
							/>
						</SpaceBetween>
					</Form>
				</form>
			) : (
				<SpaceBetween size="l">
					<Container header={<Header variant="h3">Server checks</Header>}>
						{isSettingUp ? (
							<StatusIndicator type="loading">
								Setting up your server: installing Docker and dependencies
							</StatusIndicator>
						) : isValidating && !validation ? (
							<StatusIndicator type="loading">
								Checking your server
							</StatusIndicator>
						) : (
							<SpaceBetween size="xs">
								<CheckRow
									label="Docker installed"
									ok={validation?.docker?.enabled}
								/>
								<CheckRow
									label="Network created"
									ok={validation?.isDokployNetworkInstalled}
								/>
							</SpaceBetween>
						)}
					</Container>
					{!isReady && !isSettingUp && (
						<Alert type="info">
							Setup runs after the server boots, and this page checks for it
							automatically. You can retry setup, or skip for now and come back
							to this later.
						</Alert>
					)}
					<Box float="right">
						<SpaceBetween direction="horizontal" size="xs">
							<Button
								loading={isValidating || isSettingUp}
								onClick={() => {
									if (!isReady && !isSettingUp) {
										setIsSettingUp(true);
									} else {
										refetchValidation();
									}
								}}
							>
								{!isReady && !isSettingUp ? "Retry setup" : "Check now"}
							</Button>
							<Button
								variant="primary"
								disabled={!isReady || isSettingUp}
								onClick={onNext}
							>
								Continue
							</Button>
						</SpaceBetween>
					</Box>
				</SpaceBetween>
			)}
		</SpaceBetween>
	);
};
