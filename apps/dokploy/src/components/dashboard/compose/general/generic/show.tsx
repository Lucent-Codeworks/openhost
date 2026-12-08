import Box from "@cloudscape-design/components/box";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Tabs from "@cloudscape-design/components/tabs";
import { type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { SaveBitbucketProvider } from "~/components/dashboard/application/general/generic/save-bitbucket-provider";
import { SaveGitProvider } from "~/components/dashboard/application/general/generic/save-git-provider";
import { SaveGiteaProvider } from "~/components/dashboard/application/general/generic/save-gitea-provider";
import { SaveGithubProvider } from "~/components/dashboard/application/general/generic/save-github-provider";
import { SaveGitlabProvider } from "~/components/dashboard/application/general/generic/save-gitlab-provider";
import { UnauthorizedGitProvider } from "~/components/dashboard/application/general/generic/unauthorized-git-provider";
import { api } from "~/utils/api";
import { ComposeFileEditor } from "../compose-file-editor";
import { ShowConvertedCompose } from "../show-converted-compose";

type TabState = "github" | "git" | "raw" | "gitlab" | "bitbucket" | "gitea";

interface Props {
	composeId: string;
}

export const ShowProviderFormCompose = ({ composeId }: Props) => {
	const onFollow = useFollow();
	const { data: githubProviders, isPending: isLoadingGithub } =
		api.github.githubProviders.useQuery();
	const { data: gitlabProviders, isPending: isLoadingGitlab } =
		api.gitlab.gitlabProviders.useQuery();
	const { data: bitbucketProviders, isPending: isLoadingBitbucket } =
		api.bitbucket.bitbucketProviders.useQuery();
	const { data: giteaProviders, isPending: isLoadingGitea } =
		api.gitea.giteaProviders.useQuery();
	const { data: compose, refetch } = api.compose.one.useQuery({ composeId });
	const { mutateAsync: disconnectGitProvider } =
		api.compose.disconnectGitProvider.useMutation();
	const [tab, setTab] = useState<TabState>(compose?.sourceType || "github");

	const isLoading =
		isLoadingGithub || isLoadingGitlab || isLoadingBitbucket || isLoadingGitea;

	const handleDisconnect = async () => {
		try {
			await disconnectGitProvider({ composeId });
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

	const header = (description: string, actions?: ReactNode) => (
		<Header variant="h2" description={description} actions={actions}>
			Source
		</Header>
	);

	if (isLoading) {
		return (
			<Container header={header("Where the compose file comes from.")}>
				<StatusIndicator type="loading">Loading providers</StatusIndicator>
			</Container>
		);
	}

	if (
		compose &&
		!compose.hasGitProviderAccess &&
		compose.sourceType !== "raw"
	) {
		return (
			<Container
				header={header("Connected through a git provider you can't access.")}
			>
				<UnauthorizedGitProvider
					service={compose}
					onDisconnect={handleDisconnect}
				/>
			</Container>
		);
	}

	return (
		<Container
			header={header(
				"Where the compose file comes from.",
				<ShowConvertedCompose composeId={composeId} />,
			)}
		>
			<Tabs
				activeTabId={tab}
				onChange={({ detail }) => setTab(detail.activeTabId as TabState)}
				tabs={[
					providerTab(
						"github",
						"GitHub",
						!!githubProviders?.length,
						<SaveGithubProvider composeId={composeId} />,
					),
					providerTab(
						"gitlab",
						"GitLab",
						!!gitlabProviders?.length,
						<SaveGitlabProvider composeId={composeId} />,
					),
					providerTab(
						"bitbucket",
						"Bitbucket",
						!!bitbucketProviders?.length,
						<SaveBitbucketProvider composeId={composeId} />,
					),
					providerTab(
						"gitea",
						"Gitea",
						!!giteaProviders?.length,
						<SaveGiteaProvider composeId={composeId} />,
					),
					{
						id: "git",
						label: "Git URL",
						content: <SaveGitProvider composeId={composeId} />,
					},
					{
						id: "raw",
						label: "Compose file",
						content: <ComposeFileEditor composeId={composeId} />,
					},
				]}
			/>
		</Container>
	);
};
