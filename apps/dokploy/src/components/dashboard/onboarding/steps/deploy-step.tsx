import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { StatusIndicator } from "~/components/console/status-indicator";
import { warnSkippedDomains } from "~/components/shared/skipped-domains-toast";
import { api } from "~/utils/api";
import { ScreenHeading } from "../cloud/screen-heading";

interface Props {
	environmentId?: string;
	onNext: () => void;
	/** Uses a plain heading, for callers such as the post-checkout welcome modal. */
	plainTitle?: boolean;
}

const CURATED_TEMPLATES = [
	{ id: "wordpress", name: "WordPress", logo: "wordpress.png" },
	{ id: "ghost", name: "Ghost", logo: "ghost.jpeg" },
	{ id: "n8n", name: "n8n", logo: "n8n.png" },
	{ id: "uptime-kuma", name: "Uptime Kuma", logo: "uptime-kuma.png" },
];

type Deploying = { kind: "app" | "template"; id: string; url: string };

export const DeployStep = ({ environmentId, onNext, plainTitle }: Props) => {
	const heading = (eyebrow: string, title: string, text?: string) =>
		plainTitle ? (
			<Header variant="h2" description={text}>
				{title}
			</Header>
		) : (
			<ScreenHeading eyebrow={eyebrow} title={title}>
				{text}
			</ScreenHeading>
		);
	const { data: isCloud = true } = api.settings.isCloud.useQuery();
	const { data: servers } = api.server.withSSHKey.useQuery();
	const serverId = servers?.[0]?.serverId;

	const [deploying, setDeploying] = useState<Deploying | null>(null);
	const [starting, setStarting] = useState<string | null>(null);

	const { mutateAsync: deployNginx } =
		api.application.deployNginxQuickstart.useMutation();
	const { mutateAsync: deployTemplate } =
		api.compose.deployTemplate.useMutation();
	const { mutateAsync: deployCompose } = api.compose.deploy.useMutation();
	const utils = api.useUtils();
	const { data: domainRestriction } = api.domain.restriction.useQuery();

	const { data: application } = api.application.one.useQuery(
		{ applicationId: deploying?.id ?? "" },
		{
			enabled: deploying?.kind === "app",
			refetchInterval: (query) => {
				const status = query.state.data?.applicationStatus;
				return status === "done" || status === "error" ? false : 2500;
			},
		},
	);
	const { data: compose } = api.compose.one.useQuery(
		{ composeId: deploying?.id ?? "" },
		{
			enabled: deploying?.kind === "template",
			refetchInterval: (query) => {
				const status = query.state.data?.composeStatus;
				return status === "done" || status === "error" ? false : 2500;
			},
		},
	);

	const status =
		deploying?.kind === "app"
			? application?.applicationStatus
			: compose?.composeStatus;

	if (!environmentId || (isCloud && !serverId)) {
		return (
			<SpaceBetween size="xl">
				{heading("First deploy", "Deploy something.")}
				<Alert type="info">
					{isCloud
						? "You'll need a project and a connected server before deploying. You can do that any time from the dashboard."
						: "You'll need a project before deploying. You can do that any time from the dashboard."}
				</Alert>
				<Button onClick={onNext}>Continue</Button>
			</SpaceBetween>
		);
	}

	const handleNginx = async () => {
		setStarting("nginx");
		try {
			const res = await deployNginx({ environmentId, serverId });
			setDeploying({
				kind: "app",
				id: res.applicationId,
				url: res.domainUrl ?? "",
			});
		} catch (error) {
			notify("error", {
				header: "Couldn't deploy the app",
				content: error instanceof Error ? error.message : undefined,
			});
		} finally {
			setStarting(null);
		}
	};

	const handleTemplate = async (id: string) => {
		setStarting(id);
		try {
			const composeResult = await deployTemplate({
				environmentId,
				serverId,
				id,
			});
			warnSkippedDomains(composeResult.skippedDomains);
			await deployCompose({ composeId: composeResult.composeId });
			const domains = await utils.domain.byComposeId.fetch({
				composeId: composeResult.composeId,
			});
			const domain = domains?.[0];
			setDeploying({
				kind: "template",
				id: composeResult.composeId,
				url: domain
					? `${domain.https ? "https" : "http"}://${domain.host}`
					: "",
			});
		} catch (error) {
			notify("error", {
				header: "Couldn't deploy the template",
				content: error instanceof Error ? error.message : undefined,
			});
		} finally {
			setStarting(null);
		}
	};

	if (deploying) {
		const isDone = status === "done";
		const isError = status === "error";
		const text =
			isDone && !deploying.url
				? domainRestriction
					? "Your app is deployed but has no domain yet. Add one from the allowed list in the Domains tab."
					: "Your app is deployed but has no domain yet. Add one in the Domains tab."
				: isDone
					? "Your app is up and reachable at:"
					: isError
						? "The deployment failed. You can check the logs from the dashboard later."
						: "This usually takes a minute or two the first time.";

		return (
			<SpaceBetween size="xl">
				{heading(
					isDone ? "Live" : isError ? "Deploy failed" : "Deploying",
					isDone
						? "It's live."
						: isError
							? "Something went wrong."
							: "Building your app…",
					text,
				)}
				<Container>
					{isDone && deploying.url ? (
						<SpaceBetween size="xs">
							<StatusIndicator type="success">Reachable now</StatusIndicator>
							<SpaceBetween
								direction="horizontal"
								size="xs"
								alignItems="center"
							>
								<Link href={deploying.url} external>
									{deploying.url}
								</Link>
								<CopyToClipboard
									variant="icon"
									textToCopy={deploying.url}
									copySuccessText="URL copied"
									copyErrorText="Couldn't copy the URL"
								/>
							</SpaceBetween>
						</SpaceBetween>
					) : isError ? (
						<StatusIndicator type="error">Deployment failed</StatusIndicator>
					) : isDone ? (
						<StatusIndicator type="success">Deployed</StatusIndicator>
					) : (
						<StatusIndicator type="in-progress">
							Waiting for the build to finish
						</StatusIndicator>
					)}
				</Container>
				<Button
					variant="primary"
					onClick={onNext}
					disabled={!isDone && !isError}
				>
					Continue
				</Button>
			</SpaceBetween>
		);
	}

	return (
		<SpaceBetween size="xl">
			{heading(
				"First deploy",
				"Ship something.",
				"Pick a quickstart and we'll generate a domain and deploy it for you.",
			)}
			<ColumnLayout columns={2}>
				<Container
					fitHeight
					header={
						<Header
							variant="h3"
							description={'A "Hello World" demo app, live in seconds.'}
						>
							Simple app
						</Header>
					}
				>
					<Button
						variant="primary"
						onClick={handleNginx}
						disabled={!!starting && starting !== "nginx"}
						loading={starting === "nginx"}
					>
						Deploy now
					</Button>
				</Container>
				<Container
					fitHeight
					header={
						<Header
							variant="h3"
							description="Popular open source stacks, one click away."
						>
							Docker Compose template
						</Header>
					}
				>
					<SpaceBetween size="xs">
						{CURATED_TEMPLATES.map((template) => (
							<Button
								key={template.id}
								fullWidth
								disabled={!!starting && starting !== template.id}
								loading={starting === template.id}
								onClick={() => handleTemplate(template.id)}
								iconUrl={`https://templates.dokploy.com/blueprints/${template.id}/${template.logo}`}
								iconAlt=""
							>
								{template.name}
							</Button>
						))}
					</SpaceBetween>
				</Container>
			</ColumnLayout>
		</SpaceBetween>
	);
};
