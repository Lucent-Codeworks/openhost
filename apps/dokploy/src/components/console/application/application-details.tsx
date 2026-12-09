import { Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import type { BuildType } from "~/components/dashboard/application/build/show";
import { DateTooltip } from "~/components/shared/date-tooltip";
import type { RouterOutputs } from "~/utils/api";
import { Container, ContainerHeader } from "../container";
import { BUILD_TYPE_LABEL } from "../create-application/steps";
import { KeyValueGrid } from "../key-value-grid";
import { DEPLOY_STATUS } from "../service-status";
import { StatusIndicator, type StatusType } from "../status-indicator";

type Application = RouterOutputs["application"]["one"];
type Deployment = Application["deployments"][number];

const DEPLOYMENT_STATUS: Record<
	NonNullable<Deployment["status"]>,
	{ type: StatusType; label: string }
> = {
	running: { type: "in-progress", label: "In progress" },
	done: { type: "success", label: "Succeeded" },
	error: { type: "error", label: "Failed" },
	cancelled: { type: "stopped", label: "Cancelled" },
};

const repoRef = (repository: string | null, branch: string | null) =>
	repository ? `${repository}${branch ? ` @ ${branch}` : ""}` : null;

const describeSource = (app: Application) => {
	switch (app.sourceType) {
		case "github":
			return {
				label: "GitHub",
				detail: repoRef(
					app.owner && app.repository ? `${app.owner}/${app.repository}` : null,
					app.branch,
				),
			};
		case "gitlab":
			return {
				label: "GitLab",
				detail: repoRef(
					app.gitlabPathNamespace || app.gitlabRepository,
					app.gitlabBranch,
				),
			};
		case "bitbucket":
			return {
				label: "Bitbucket",
				detail: repoRef(
					app.bitbucketOwner && app.bitbucketRepository
						? `${app.bitbucketOwner}/${app.bitbucketRepository}`
						: null,
					app.bitbucketBranch,
				),
			};
		case "gitea":
			return {
				label: "Gitea",
				detail: repoRef(
					app.giteaOwner && app.giteaRepository
						? `${app.giteaOwner}/${app.giteaRepository}`
						: null,
					app.giteaBranch,
				),
			};
		case "git":
			return {
				label: "Git",
				detail: repoRef(app.customGitUrl, app.customGitBranch),
			};
		case "docker":
			return { label: "Docker image", detail: app.dockerImage };
		case "drop":
			return { label: "Upload", detail: "Files uploaded from the dashboard" };
		default:
			return { label: "Not set up", detail: null };
	}
};

const latest = (deployments: Deployment[]) =>
	deployments.reduce<Deployment | undefined>(
		(newest, deployment) =>
			!newest || deployment.createdAt > newest.createdAt ? deployment : newest,
		undefined,
	);

export const ApplicationDetails = ({
	application,
	hostIp,
	tabLink,
}: {
	application: Application;
	hostIp?: string;
	/** Builds a link to one of the page's tabs. */
	tabLink: (tab: string) => { to: "."; search: { tab: string } };
}) => {
	const status = DEPLOY_STATUS[application.applicationStatus];
	const source = describeSource(application);
	// Uploaded archives are built like repositories; only images skip the build.
	const builds = application.sourceType !== "docker";
	const deployment = latest(application.deployments);
	const [domain, ...otherDomains] = application.domains;
	const ip = application.server?.ipAddress ?? hostIp;
	const autoDeploy = application.autoDeploy
		? application.sourceType === "github" && application.triggerType === "tag"
			? "On, for new tags"
			: "On, for pushes"
		: "Off";

	return (
		<Container header={<ContainerHeader title="Details" />}>
			<KeyValueGrid
				columns={4}
				items={[
					{
						label: "Status",
						value: (
							<StatusIndicator type={status.type}>
								{status.label}
							</StatusIndicator>
						),
					},
					{
						label: "Source",
						value: source.label,
						hint: source.detail && (
							<span className="break-all font-mono">{source.detail}</span>
						),
					},
					{
						label: "Build type",
						value: builds
							? (BUILD_TYPE_LABEL[application.buildType as BuildType] ??
								application.buildType)
							: "None",
					},
					{
						label: "Server",
						value: application.server?.name ?? "openhost host",
						hint: ip && <span className="font-mono">{ip}</span>,
					},
					{
						label: "Domain",
						value: domain ? (
							<a
								href={`${domain.https ? "https" : "http"}://${domain.host}${domain.path ?? ""}`}
								target="_blank"
								rel="noreferrer"
								className="inline-flex items-center gap-1 break-all text-primary hover:underline"
							>
								{domain.host}
								<ExternalLink aria-hidden className="size-3 shrink-0" />
							</a>
						) : (
							<Link
								{...tabLink("domains")}
								className="text-primary hover:underline"
							>
								Add a domain
							</Link>
						),
						hint:
							otherDomains.length > 0 ? (
								<Link {...tabLink("domains")} className="hover:underline">
									and {otherDomains.length} more
								</Link>
							) : undefined,
					},
					{
						label: "App name",
						value: (
							<code className="break-all font-mono text-xs">
								{application.appName}
							</code>
						),
					},
					{
						label: "Last deployment",
						value: deployment ? (
							<Link {...tabLink("deployments")} className="hover:underline">
								<StatusIndicator
									type={DEPLOYMENT_STATUS[deployment.status ?? "done"].type}
								>
									{DEPLOYMENT_STATUS[deployment.status ?? "done"].label}
								</StatusIndicator>
							</Link>
						) : (
							"Never deployed"
						),
						hint: deployment && <DateTooltip date={deployment.createdAt} />,
					},
					{ label: "Auto-deploy", value: autoDeploy },
				]}
			/>
		</Container>
	);
};
