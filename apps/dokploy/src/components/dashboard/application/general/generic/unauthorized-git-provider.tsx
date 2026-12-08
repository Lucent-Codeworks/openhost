import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { DialogAction } from "~/components/shared/dialog-action";
import type { RouterOutputs } from "~/utils/api";

interface Props {
	service:
		| RouterOutputs["application"]["one"]
		| RouterOutputs["compose"]["one"];
	onDisconnect: () => void;
}

const PROVIDER_NAMES: Record<string, string> = {
	github: "GitHub",
	gitlab: "GitLab",
	bitbucket: "Bitbucket",
	gitea: "Gitea",
	git: "Git",
};

const repositoryInfo = (service: Props["service"]) => {
	switch (service.sourceType) {
		case "github":
			return {
				repo: service.repository,
				branch: service.branch,
				owner: service.owner,
			};
		case "gitlab":
			return {
				repo: service.gitlabRepository,
				branch: service.gitlabBranch,
				owner: service.gitlabOwner,
			};
		case "bitbucket":
			return {
				repo: service.bitbucketRepository,
				branch: service.bitbucketBranch,
				owner: service.bitbucketOwner,
			};
		case "gitea":
			return {
				repo: service.giteaRepository,
				branch: service.giteaBranch,
				owner: service.giteaOwner,
			};
		case "git":
			return {
				repo: service.customGitUrl,
				branch: service.customGitBranch,
				owner: null,
			};
		default:
			return { repo: null, branch: null, owner: null };
	}
};

export const UnauthorizedGitProvider = ({ service, onDisconnect }: Props) => {
	const [confirming, setConfirming] = useState(false);
	const { repo, branch, owner } = repositoryInfo(service);
	const provider = PROVIDER_NAMES[service.sourceType] ?? service.sourceType;

	return (
		<SpaceBetween size="m">
			<Alert type="info">
				This service uses a {provider} provider you don't have access to. You
				can see the repository, but not change its configuration.
			</Alert>
			<Container
				header={
					<Header
						variant="h3"
						description="Disconnect to choose a repository from your own git providers."
						actions={
							<Button onClick={() => setConfirming(true)}>
								Disconnect repository
							</Button>
						}
					>
						{provider} repository
					</Header>
				}
			>
				<KeyValuePairs
					columns={3}
					items={[
						{ label: "Owner", value: owner || "-" },
						{ label: "Repository", value: repo || "-" },
						{ label: "Branch", value: branch || "-" },
					]}
				/>
			</Container>
			<DialogAction
				open={confirming}
				onOpenChange={setConfirming}
				title="Disconnect repository"
				confirmLabel="Disconnect"
				description="You can then connect a repository from one of your own git providers."
				onClick={async () => onDisconnect()}
			/>
		</SpaceBetween>
	);
};
