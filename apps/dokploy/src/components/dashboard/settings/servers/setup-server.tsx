import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Tabs from "@cloudscape-design/components/tabs";
import { type ReactNode, useState } from "react";
import { Trigger } from "~/components/kit/trigger";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";
import { type LogLine, parseLogs } from "../../docker/logs/utils";
import { VirtualLogList } from "../../docker/logs/virtual-log-list";
import { EditScript } from "./edit-script";
import { GPUSupport } from "./gpu-support";
import { SetupMonitoring } from "./setup-monitoring";
import { ValidateServer } from "./validate-server";

const DISTROS = [
	"Ubuntu 24.04 LTS",
	"Ubuntu 23.10",
	"Ubuntu 22.04 LTS",
	"Ubuntu 20.04 LTS",
	"Ubuntu 18.04 LTS",
	"Debian 12",
	"Debian 11",
	"Debian 10",
	"Fedora 40",
	"CentOS 9",
	"CentOS 8",
];

interface Props {
	serverId: string;
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	defaultTab?: string;
}

export const SetupServer = ({
	serverId,
	children,
	open,
	onOpenChange,
	defaultTab = "ssh-keys",
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [tab, setTab] = useState(defaultTab);

	const { data: server } = api.server.one.useQuery(
		{ serverId },
		{ enabled: !!serverId },
	);
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const isBuildServer = server?.serverType === "build";

	const [logs, setLogs] = useState<LogLine[]>([]);
	const [isDeploying, setIsDeploying] = useState(false);
	const [finished, setFinished] = useState(false);

	api.server.setupWithLogs.useSubscription(
		{ serverId },
		{
			enabled: isDeploying,
			onData(log) {
				if (log === "Deployment completed successfully!") {
					setIsDeploying(false);
					setFinished(true);
				}
				setLogs((prev) => [...prev, ...parseLogs(log)]);
			},
			onError() {
				setIsDeploying(false);
			},
		},
	);

	const startSetup = () => {
		setLogs([]);
		setFinished(false);
		setIsDeploying(true);
	};

	const sshLogin = `ssh ${server?.username}@${server?.ipAddress}`;
	const addKey = `echo "${server?.sshKey?.publicKey}" >> ~/.ssh/authorized_keys`;

	const sshKeysTab = (
		<SpaceBetween size="l">
			<Box>
				Add the server's public key either when you create the server at your
				provider, or by hand over SSH.
			</Box>
			<Container
				header={
					<Header
						variant="h3"
						actions={
							<CopyToClipboard
								variant="button"
								textToCopy={server?.sshKey?.publicKey || ""}
								copyButtonText="Copy public key"
								copySuccessText="Public key copied"
								copyErrorText="Couldn't copy the key"
							/>
						}
						description={
							<Link
								external
								href="https://docs.dokploy.com/docs/core/remote-servers/instructions#requirements"
							>
								Provider tutorial
							</Link>
						}
					>
						At your provider ({server?.sshKey?.name})
					</Header>
				}
			>
				Paste the public key into your provider's SSH key field when you create
				the server.
			</Container>
			<Container header={<Header variant="h3">Manually</Header>}>
				<SpaceBetween size="m">
					<SpaceBetween size="xxs">
						<Box variant="awsui-key-label">1. Log in to your server</Box>
						<CopyToClipboard
							variant="inline"
							textToCopy={sshLogin}
							copySuccessText="Copied"
							copyErrorText="Couldn't copy"
						/>
					</SpaceBetween>
					<SpaceBetween size="xxs">
						<Box variant="awsui-key-label">2. Authorize the key</Box>
						<CopyToClipboard
							variant="inline"
							textToCopy={addKey}
							copySuccessText="Copied"
							copyErrorText="Couldn't copy"
						/>
					</SpaceBetween>
					<Box>3. Test the connection from the terminal or the Setup tab.</Box>
				</SpaceBetween>
			</Container>
			<Container
				header={
					<Header
						variant="h3"
						description="These distributions are tested and give the best experience."
					>
						Supported distributions
					</Header>
				}
			>
				<ColumnLayout columns={3} variant="text-grid">
					{DISTROS.map((d) => (
						<Box key={d}>{d}</Box>
					))}
				</ColumnLayout>
			</Container>
		</SpaceBetween>
	);

	const setupTab = (
		<SpaceBetween size="l">
			<Box>
				When the server is ready, run the setup script to install Docker,
				Traefik and everything else openhost needs. You can modify the script
				first.
			</Box>
			<SpaceBetween direction="horizontal" size="xs">
				<EditScript serverId={server?.serverId || ""} />
				<Button variant="primary" loading={isDeploying} onClick={startSetup}>
					Run setup
				</Button>
			</SpaceBetween>
			{finished && (
				<StatusIndicator type="success">Setup completed</StatusIndicator>
			)}
			{(isDeploying || logs.length > 0) && (
				<VirtualLogList
					logs={logs}
					noTimestamp
					className="h-[420px] rounded-md bg-[#fafafa] dark:bg-[#050506]"
				>
					<Box textAlign="center" padding="xl">
						<StatusIndicator type="loading">Starting setup</StatusIndicator>
					</Box>
				</VirtualLogList>
			)}
		</SpaceBetween>
	);

	return (
		<>
			{children && open === undefined && (
				<Trigger onOpen={() => setIsOpen(true)}>{children}</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				size="x-large"
				header={
					<Header
						variant="h2"
						description="Install everything openhost needs on this server."
					>
						Set up {server?.name ?? "server"}
					</Header>
				}
			>
				{!server?.sshKeyId ? (
					<AlertBlock type="warning">
						Add an SSH key to this server before setting it up. You can assign
						one with Edit server.
					</AlertBlock>
				) : (
					<SpaceBetween size="m">
						<AlertBlock type="info">
							You can connect as root, or as a non-root user with passwordless
							sudo configured.
						</AlertBlock>
						<Tabs
							activeTabId={tab}
							onChange={({ detail }) => setTab(detail.activeTabId)}
							tabs={[
								{ id: "ssh-keys", label: "SSH keys", content: sshKeysTab },
								{ id: "deployments", label: "Setup", content: setupTab },
								{
									id: "validate",
									label: "Validate",
									content: <ValidateServer serverId={serverId} />,
								},
								...(!isBuildServer && isCloud
									? [
											{
												id: "monitoring",
												label: "Monitoring",
												content: <SetupMonitoring serverId={serverId} />,
											},
										]
									: []),
								...(!isBuildServer
									? [
											{
												id: "gpu-setup",
												label: "GPU setup",
												content: <GPUSupport serverId={serverId} />,
											},
										]
									: []),
							]}
						/>
					</SpaceBetween>
				)}
			</Modal>
		</>
	);
};
