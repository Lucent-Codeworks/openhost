import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tiles from "@cloudscape-design/components/tiles";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { StatusIndicator } from "~/components/console/status-indicator";
import { api } from "~/utils/api";
import { Confetti } from "../steps/complete-step";
import { ScreenHeading } from "./screen-heading";
import { trackOnboarding } from "./track";

const TEMPLATES = [
	{
		id: "wordpress",
		name: "WordPress",
		desc: "Website and blog",
		logo: "wordpress.png",
	},
	{ id: "n8n", name: "n8n", desc: "Workflow automation", logo: "n8n.png" },
	{
		id: "uptime-kuma",
		name: "Uptime Kuma",
		desc: "Uptime monitoring",
		logo: "uptime-kuma.png",
	},
	{
		id: "ghost",
		name: "Ghost",
		desc: "Publishing platform",
		logo: "ghost.jpeg",
	},
];

const OWN_OPTIONS = [
	{
		id: "git",
		title: "From a Git repository",
		desc: "GitHub, GitLab or any Git URL.",
	},
	{
		id: "image",
		title: "From a Docker image",
		desc: "Any public or private image.",
	},
];

export interface OnboardingProject {
	projectId: string;
	environmentId: string;
}

interface Props {
	onFinish: (project?: OnboardingProject) => Promise<void>;
	onDeployed: () => void;
}

interface StoredDeploy {
	templateId: string;
	project: OnboardingProject;
	deployment: { composeId: string; url: string };
}

const STORAGE_KEY = "dokploy-onboarding-deploy";

// A reload in the middle of the deploy would otherwise drop the result and
// offer to deploy a second template.
const readStoredDeploy = (): StoredDeploy | null => {
	try {
		return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
	} catch {
		return null;
	}
};

const storeDeploy = (value: StoredDeploy | null) => {
	try {
		if (value) {
			sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
		} else {
			sessionStorage.removeItem(STORAGE_KEY);
		}
	} catch {}
};

export const DeployScreen = ({ onFinish, onDeployed }: Props) => {
	const utils = api.useUtils();
	const { data: servers } = api.server.withSSHKey.useQuery();
	const serverId = servers?.[0]?.serverId;

	const { mutateAsync: createProject } = api.project.create.useMutation();
	const { mutateAsync: deployTemplate } =
		api.compose.deployTemplate.useMutation();
	const { mutateAsync: deployCompose } = api.compose.deploy.useMutation();

	const [stored] = useState(readStoredDeploy);
	const [templateId, setTemplateId] = useState(stored?.templateId ?? "");
	const [isStarting, setIsStarting] = useState(false);
	const [isLeaving, setIsLeaving] = useState<string | null>(null);
	const [project, setProject] = useState<OnboardingProject | null>(
		stored?.project ?? null,
	);
	const [deployment, setDeployment] = useState<{
		composeId: string;
		url: string;
	} | null>(stored?.deployment ?? null);

	const { data: compose, error: composeError } = api.compose.one.useQuery(
		{ composeId: deployment?.composeId ?? "" },
		{
			enabled: !!deployment,
			refetchInterval: (query) => {
				const status = query.state.data?.composeStatus;
				return status === "done" || status === "error" ? false : 2500;
			},
		},
	);
	const composeCode = composeError?.data?.code;
	const composeDenied =
		composeCode === "UNAUTHORIZED" || composeCode === "FORBIDDEN";
	const composeGone = composeCode === "NOT_FOUND" || composeDenied;
	useEffect(() => {
		if (!composeGone) return;
		storeDeploy(null);
		setDeployment(null);
		if (composeDenied) {
			setProject(null);
			setTemplateId("");
		}
	}, [composeGone, composeDenied]);

	const deployStatus = deployment ? compose?.composeStatus : undefined;

	useEffect(() => {
		if (deployStatus !== "done") return;
		storeDeploy(null);
		trackOnboarding("template_deploy_succeeded", { template: templateId });
		onDeployed();
	}, [deployStatus]);

	const isDeploying =
		!!deployment && deployStatus !== "done" && deployStatus !== "error";
	const template = TEMPLATES.find((item) => item.id === templateId);

	const ensureProject = async () => {
		if (project) return project;
		const existing = await utils.project.all.fetch();
		const first = existing?.[0];
		const firstEnvironment = first?.environments?.[0];
		if (first && firstEnvironment) {
			const found = {
				projectId: first.projectId,
				environmentId: firstEnvironment.environmentId,
			};
			setProject(found);
			return found;
		}
		const result = await createProject({
			name: "My first project",
			description: "",
		});
		await utils.project.all.invalidate();
		const created = {
			projectId: result.project.projectId,
			environmentId: result.environment?.environmentId ?? "",
		};
		setProject(created);
		return created;
	};

	const handleDeploy = async () => {
		if (!template || !serverId) return;
		trackOnboarding("first_deploy_option_chosen", {
			option: "template",
			template: template.id,
		});
		setIsStarting(true);
		try {
			const target = await ensureProject();
			const created = await deployTemplate({
				environmentId: target.environmentId,
				serverId,
				id: template.id,
			});
			await deployCompose({ composeId: created.composeId });
			const domains = await utils.domain.byComposeId.fetch({
				composeId: created.composeId,
			});
			const host = domains?.[0]?.host;
			const started = {
				composeId: created.composeId,
				url: host ? `http://${host}` : "",
			};
			storeDeploy({
				templateId: template.id,
				project: target,
				deployment: started,
			});
			setDeployment(started);
		} catch (error) {
			notify("error", {
				header: "Couldn't deploy the template",
				content: error instanceof Error ? error.message : undefined,
			});
		} finally {
			setIsStarting(false);
		}
	};

	const handleOwnCode = async (id: string) => {
		trackOnboarding("first_deploy_option_chosen", { option: id });
		setIsLeaving(id);
		try {
			const target = await ensureProject();
			storeDeploy(null);
			await onFinish(target);
		} catch (error) {
			notify("error", {
				header: "Couldn't create the project",
				content: error instanceof Error ? error.message : undefined,
			});
			setIsLeaving(null);
		}
	};

	const ownOptions = (title: string) => (
		<Container header={<Header variant="h2">{title}</Header>}>
			<ColumnLayout columns={2}>
				{OWN_OPTIONS.map((option) => (
					<SpaceBetween key={option.id} size="xs">
						<Box variant="h4">{option.title}</Box>
						<Box color="text-body-secondary">{option.desc}</Box>
						<Button
							loading={isLeaving === option.id}
							disabled={
								(isLeaving !== null && isLeaving !== option.id) ||
								isStarting ||
								isDeploying
							}
							onClick={() => handleOwnCode(option.id)}
						>
							Open my project
						</Button>
					</SpaceBetween>
				))}
			</ColumnLayout>
		</Container>
	);

	if (deployment && deployStatus === "done") {
		return (
			<SpaceBetween size="xl">
				<Confetti />
				<ScreenHeading
					eyebrow="Live"
					title={`${template?.name ?? "Your app"} is running.`}
				>
					Your first deploy worked, on your own server. Open it, or deploy your
					own app next.
				</ScreenHeading>
				{deployment.url && (
					<Container>
						<SpaceBetween size="xs">
							<StatusIndicator type="success">Reachable now</StatusIndicator>
							<Link href={deployment.url} external>
								{deployment.url}
							</Link>
						</SpaceBetween>
					</Container>
				)}
				{ownOptions("Next, your own code")}
				<Button
					variant="primary"
					loading={isLeaving === "dashboard"}
					onClick={async () => {
						setIsLeaving("dashboard");
						storeDeploy(null);
						await onFinish(project ?? undefined);
					}}
				>
					Go to my project
				</Button>
			</SpaceBetween>
		);
	}

	return (
		<SpaceBetween size="xl">
			<ScreenHeading eyebrow="Server connected" title="Ship something.">
				Your server is ready. Deploy something to it right away.
			</ScreenHeading>
			<Container
				header={
					<Header
						variant="h2"
						description="One click, with no repository or build settings. See an app running on your server before you connect your own code."
						info={<Box variant="small">Recommended</Box>}
					>
						Start from a template
					</Header>
				}
				footer={
					isDeploying ? (
						<div aria-live="polite">
							<StatusIndicator type="loading">
								Deploying {template?.name} to your server. This usually takes a
								minute or two.
							</StatusIndicator>
						</div>
					) : (
						<Button
							variant="primary"
							loading={isStarting}
							disabled={!serverId || !template}
							onClick={handleDeploy}
						>
							{template ? `Deploy ${template.name}` : "Pick a template"}
						</Button>
					)
				}
			>
				<SpaceBetween size="l">
					<Tiles
						value={templateId || null}
						onChange={({ detail }) => setTemplateId(detail.value)}
						columns={2}
						items={TEMPLATES.map((item) => ({
							value: item.id,
							label: item.name,
							description: item.desc,
							disabled: isStarting || isDeploying,
							image: (
								<img
									src={`https://templates.dokploy.com/blueprints/${item.id}/${item.logo}`}
									alt=""
									className="size-8 object-contain"
								/>
							),
						}))}
					/>
					{deployStatus === "error" && (
						<Alert type="error">
							The deployment failed. Try another template, or open the project
							to read the logs.
						</Alert>
					)}
				</SpaceBetween>
			</Container>
			{ownOptions("Or deploy your own code")}
		</SpaceBetween>
	);
};
