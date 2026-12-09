import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import copy from "copy-to-clipboard";
import { useEffect, useRef, useState } from "react";
import { StatusIndicator } from "~/components/console/status-indicator";
import {
	CONNECT_FAILURES,
	CONNECT_STEPS,
	type ConnectFailKind,
} from "~/lib/onboarding";
import { api } from "~/utils/api";
import { BackLink, ScreenHeading } from "./screen-heading";
import { trackOnboarding } from "./track";

const SERVER_NAME = "My first server";
const STORAGE_KEY = "dokploy-onboarding-connect";
const SETUP_STEP = CONNECT_STEPS.length - 1;
const SETUP_TIMEOUT_MS = 10 * 60 * 1000;

type Phase = "waiting" | "resuming" | "setup" | "installing" | "failed";

type PendingCommand = { sshKeyId: string; token: string; expiresAt: number };

const isFresh = (pending: PendingCommand) =>
	pending.expiresAt * 1000 > Date.now();

// Kept across reloads so each visit doesn't create another SSH key.
const readPending = (): PendingCommand | null => {
	try {
		const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
		return stored && isFresh(stored) ? stored : null;
	} catch {
		return null;
	}
};

const storePending = (pending: PendingCommand | null) => {
	try {
		if (pending) {
			sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
		} else {
			sessionStorage.removeItem(STORAGE_KEY);
		}
	} catch {}
};

// biome-ignore lint/suspicious/noControlCharactersInRegex: strips terminal colors
const ANSI_PATTERN = /\u001b\[[0-9;]*[A-Za-z]/g;

const isConnectFailKind = (
	value: string | null | undefined,
): value is ConnectFailKind => !!value && value in CONNECT_FAILURES;

interface Props {
	onBack: () => void;
	onConnected: () => void;
}

export const ConnectScreen = ({ onBack, onConnected }: Props) => {
	const { data: existingServers } = api.server.all.useQuery();
	const {
		mutateAsync: generateCommand,
		isError: generateFailed,
		error: generateError,
	} = api.server.generateConnectCommand.useMutation();

	const [phase, setPhase] = useState<Phase>("waiting");
	const [serverId, setServerId] = useState<string | null>(null);
	const [pending, setPending] = useState<PendingCommand | null>(null);
	const [copied, setCopied] = useState(false);
	const isGenerating = useRef(false);

	const generate = async () => {
		if (isGenerating.current) return;
		isGenerating.current = true;
		try {
			const result = await generateCommand({
				name: SERVER_NAME,
				onboarding: true,
			});
			const next = {
				sshKeyId: result.sshKeyId,
				token: result.token,
				expiresAt: result.expiresAt,
			};
			storePending(next);
			setPending(next);
		} catch {
		} finally {
			isGenerating.current = false;
		}
	};

	useEffect(() => {
		if (!existingServers || existingServers.length > 0 || pending) return;
		const stored = readPending();
		if (stored) {
			setPending(stored);
		} else {
			generate();
		}
	}, [existingServers, pending]);

	useEffect(() => {
		if (!pending || serverId) return;
		const timeout = setTimeout(
			() => {
				storePending(null);
				setPending(null);
			},
			Math.max(pending.expiresAt * 1000 - Date.now(), 0),
		);
		return () => clearTimeout(timeout);
	}, [pending, serverId]);

	const command = pending
		? `curl -fsSL "${window.location.origin}/api/connect/${pending.token}?setup=true" | sudo bash`
		: "";

	const isWaiting = phase === "waiting" && !!pending && !serverId;
	const { data: connected } = api.server.connectStatus.useQuery(
		{ sshKeyId: pending?.sshKeyId ?? "" },
		{ enabled: isWaiting, refetchInterval: 3000 },
	);
	const { data: connectFailure } = api.server.connectFailure.useQuery(
		undefined,
		{ enabled: isWaiting, refetchInterval: 3000 },
	);

	useEffect(() => {
		if (!connected || serverId) return;
		storePending(null);
		setServerId(connected.serverId);
		setPhase("setup");
	}, [connected]);

	// A server added in an earlier visit only needs its install finished.
	useEffect(() => {
		const existing = existingServers?.[0];
		if (existing && !serverId && phase === "waiting") {
			setServerId(existing.serverId);
			setPhase("resuming");
		}
	}, [existingServers]);

	const { refetch: validate } = api.server.validate.useQuery(
		{ serverId: serverId ?? "" },
		{ enabled: false, retry: false },
	);

	const isInstalling = phase === "setup" || phase === "installing";
	const { data: setup, refetch: refetchSetup } = api.server.setupLog.useQuery(
		{ serverId: serverId ?? "" },
		{
			enabled: !!serverId && (isInstalling || phase === "failed"),
			refetchInterval: isInstalling ? 2000 : false,
		},
	);
	const setupStatus = setup?.status;
	const setupLog = (setup?.log ?? "").replace(ANSI_PATTERN, "").trim();
	const logRef = useRef<HTMLPreElement>(null);

	useEffect(() => {
		logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
	}, [setupLog]);

	useEffect(() => {
		if (phase !== "resuming" || !serverId) return;
		const resume = async () => {
			const { data: previous } = await refetchSetup();
			if (previous?.status === "done") {
				onConnected();
				return;
			}
			setPhase(previous?.status === "running" ? "setup" : "installing");
		};
		resume();
	}, [phase, serverId]);

	const failSetup = () => setPhase("failed");

	const finishSetup = async () => {
		const { data: validation } = await validate();
		if (validation?.docker?.enabled && validation.isDokployNetworkInstalled) {
			onConnected();
			return;
		}
		failSetup();
	};

	api.server.setupWithLogs.useSubscription(
		{ serverId: serverId ?? "" },
		{
			enabled: !!serverId && phase === "installing",
			onData(log) {
				if (typeof log !== "string") return;
				if (log.includes("Setup Server:")) {
					finishSetup();
				} else if (log.includes("❌")) {
					failSetup();
				}
			},
			onError: failSetup,
		},
	);

	useEffect(() => {
		if (phase !== "setup") return;
		if (setupStatus === "done") finishSetup();
		if (setupStatus === "error") failSetup();
	}, [phase, setupStatus]);

	useEffect(() => {
		if (!isInstalling) return;
		const timeout = setTimeout(failSetup, SETUP_TIMEOUT_MS);
		return () => clearTimeout(timeout);
	}, [phase]);

	useEffect(() => {
		if (!copied) return;
		const timeout = setTimeout(() => setCopied(false), 1800);
		return () => clearTimeout(timeout);
	}, [copied]);

	const failKind: ConnectFailKind | null =
		phase === "failed"
			? "setup"
			: isWaiting && isConnectFailKind(connectFailure)
				? connectFailure
				: null;
	const failure = failKind ? CONNECT_FAILURES[failKind] : null;
	const activeStep = isInstalling ? SETUP_STEP : 0;
	const isBusy = isInstalling || phase === "resuming";
	const showSteps = isBusy || !!failure;

	const stepStatus = (index: number) => {
		if (index === failure?.step) return "error" as const;
		if (failure ? index < failure.step : index < activeStep)
			return "success" as const;
		if (!failure && isBusy && index === activeStep) return "loading" as const;
		return "pending" as const;
	};

	return (
		<SpaceBetween size="xl">
			<SpaceBetween size="s">
				<BackLink onClick={onBack} />
				<ScreenHeading eyebrow="Connect" title="Connect your server.">
					One command: paste it on your server and openhost finds it by itself.
					It checks the server first and installs Docker for you.
				</ScreenHeading>
			</SpaceBetween>

			{!serverId && (
				<Container
					header={
						<Header
							variant="h2"
							description="It adds openhost's public SSH key and tells openhost where the server is. It works once and expires in 1 hour."
							actions={
								<Button
									iconName={copied ? "status-positive" : "copy"}
									disabled={!command}
									onClick={() => {
										copy(command);
										setCopied(true);
										trackOnboarding("connect_command_copied");
									}}
								>
									{copied ? "Copied" : "Copy"}
								</Button>
							}
						>
							Run this on your server as root
						</Header>
					}
				>
					{command ? (
						<pre
							translate="no"
							className="overflow-x-auto whitespace-pre-wrap break-all rounded bg-zinc-950 px-4 py-3 font-mono text-sm text-zinc-100"
						>
							{command}
						</pre>
					) : generateFailed ? (
						<Alert
							type="error"
							action={<Button onClick={generate}>Try again</Button>}
						>
							{generateError?.message ?? "Couldn't generate the command."}
						</Alert>
					) : (
						<StatusIndicator type="loading">
							Generating your command
						</StatusIndicator>
					)}
				</Container>
			)}

			{isWaiting && !failure && (
				<Container>
					<div aria-live="polite">
						<StatusIndicator type="loading">
							Waiting for your server
						</StatusIndicator>
						<Box variant="small" color="text-body-secondary">
							This page updates by itself when the command runs.
						</Box>
					</div>
				</Container>
			)}

			{showSteps && (
				<Container
					header={
						<Header variant="h2">
							{failure
								? "Setup stopped"
								: isInstalling
									? "Installing on your server"
									: "Checking your server"}
						</Header>
					}
				>
					<SpaceBetween size="l">
						<div aria-live="polite">
							<SpaceBetween size="xs">
								{CONNECT_STEPS.map((label, index) => (
									<StatusIndicator key={label} type={stepStatus(index)}>
										{label}
										{stepStatus(index) === "loading" &&
											index === SETUP_STEP &&
											" (this takes a few minutes)"}
									</StatusIndicator>
								))}
							</SpaceBetween>
						</div>
						{serverId && setupLog && (
							<pre
								ref={logRef}
								aria-label="Setup log"
								className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-zinc-950 px-4 py-3 font-mono text-xs leading-relaxed text-zinc-300"
							>
								{setupLog}
							</pre>
						)}
						{failure && (
							<Alert
								type="error"
								header={failure.title}
								action={
									failKind === "setup" ? (
										<Button onClick={() => setPhase("installing")}>
											I fixed it, check again
										</Button>
									) : undefined
								}
							>
								<SpaceBetween size="xs">
									<span>{failure.body}</span>
									<ol className="list-decimal pl-5 space-y-1">
										{failure.fix.map((step) => (
											<li key={step}>{step}</li>
										))}
									</ol>
									{failKind !== "setup" && (
										<Box variant="small" color="text-body-secondary">
											This page updates by itself when the command runs again.
											We've emailed you these steps too.
										</Box>
									)}
								</SpaceBetween>
							</Alert>
						)}
					</SpaceBetween>
				</Container>
			)}
		</SpaceBetween>
	);
};
