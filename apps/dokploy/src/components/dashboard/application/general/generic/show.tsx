import Box from "@cloudscape-design/components/box";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Tabs from "@cloudscape-design/components/tabs";
import { type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { SaveDockerProvider } from "~/components/dashboard/application/general/generic/save-docker-provider";
import { SaveGitProvider } from "~/components/dashboard/application/general/generic/save-git-provider";
import { SaveGiteaProvider } from "~/components/dashboard/application/general/generic/save-gitea-provider";
import { SaveGithubProvider } from "~/components/dashboard/application/general/generic/save-github-provider";
import { api } from "~/utils/api";
import { SaveBitbucketProvider } from "./save-bitbucket-provider";
import { SaveDragNDrop } from "./save-drag-n-drop";
import { SaveGitlabProvider } from "./save-gitlab-provider";
import { UnauthorizedGitProvider } from "./unauthorized-git-provider";

type TabState =
	| "github"
	| "docker"
	| "git"
	| "drop"
	| "gitlab"
	| "bitbucket"
	| "gitea";

interface Props {
	applicationId: string;
}

export const ShowProviderForm = ({ applicationId }: Props) => {
	const onFollow = useFollow();
	const { data: githubProviders, isPending: isLoadingGithub } =
		api.github.githubProviders.useQuery();
	const { data: gitlabProviders, isPending: isLoadingGitlab } =
		api.gitlab.gitlabProviders.useQuery();
	const { data: bitbucketProviders, isPending: isLoadingBitbucket } =
		api.bitbucket.bitbucketProviders.useQuery();
	const { data: giteaProviders, isPending: isLoadingGitea } =
		api.gitea.giteaProviders.useQuery();
	const { data: application, refetch } = api.application.one.useQuery({
		applicationId,
	});
	const { mutateAsync: disconnectGitProvider } =
		api.application.disconnectGitProvider.useMutation();
	const [tab, setTab] = useState<TabState>(application?.sourceType || "github");

	const isLoading =
		isLoadingGithub || isLoadingGitlab || isLoadingBitbucket || isLoadingGitea;

	const handleDisconnect = async () => {
		try {
			await disconnectGitProvider({ applicationId });
			notify("success", { header: "Repository disconnected" });
			await refetch();
		} catch (error) {
			notify("error", {
				header: "Failed to disconnect the repository",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	const notConfigured = (name: string) => (
		<Box textAlign="center" color="text-body-secondary" padding="xl">
			No {name} account is connected yet.{" "}
			<Link href="/dashboard/settings/git-providers" onFollow={onFollow}>
				Connect one in Git providers
			</Link>
			.
		</Box>
	);

	const providerTab = (
		id: TabState,
		label: string,
		connected: boolean,
		form: ReactNode,
	) => ({
		id,
		label,
		content: connected ? form : notConfigured(label),
	});

	const header = (description: string) => (
		<Header variant="h2" description={description}>
			Source
		</Header>
	);

	if (isLoading) {
		return (
			<Container
				header={header("Where the code for this application comes from.")}
			>
				<StatusIndicator type="loading">Loading providers</StatusIndicator>
			</Container>
		);
	}

	if (
		application &&
		!application.hasGitProviderAccess &&
		application.sourceType !== "docker" &&
		application.sourceType !== "drop"
	) {
		return (
			<Container
				header={header("Connected through a git provider you can't access.")}
			>
				<UnauthorizedGitProvider
					service={application}
					onDisconnect={handleDisconnect}
				/>
			</Container>
		);
	}

	return (
		<Container
			header={header("Where the code for this application comes from.")}
		>
			<Tabs
				activeTabId={tab}
				onChange={({ detail }) => setTab(detail.activeTabId as TabState)}
				tabs={[
					providerTab(
						"github",
						"GitHub",
						!!githubProviders?.length,
						<SaveGithubProvider applicationId={applicationId} />,
					),
					providerTab(
						"gitlab",
						"GitLab",
						!!gitlabProviders?.length,
						<SaveGitlabProvider applicationId={applicationId} />,
					),
					providerTab(
						"bitbucket",
						"Bitbucket",
						!!bitbucketProviders?.length,
						<SaveBitbucketProvider applicationId={applicationId} />,
					),
					providerTab(
						"gitea",
						"Gitea",
						!!giteaProviders?.length,
						<SaveGiteaProvider applicationId={applicationId} />,
					),
					{
						id: "docker",
						label: "Docker image",
						content: <SaveDockerProvider applicationId={applicationId} />,
					},
					{
						id: "git",
						label: "Git URL",
						content: <SaveGitProvider applicationId={applicationId} />,
					},
					{
						id: "drop",
						label: "Upload",
						content: <SaveDragNDrop applicationId={applicationId} />,
					},
				]}
			/>
		</Container>
	);
};
