import Alert from "@cloudscape-design/components/alert";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { RhfInput } from "~/components/kit/rhf";
import { api } from "~/utils/api";
import { SearchSelect } from "../search-select";
import { useFollow } from "../use-follow";
import type { ApplicationForm, HostedSource as HostedProvider } from "./schema";

export const HOSTED_LABEL: Record<HostedProvider, string> = {
	github: "GitHub",
	gitlab: "GitLab",
	bitbucket: "Bitbucket",
	gitea: "Gitea",
};

/** One shape for every host's repositories, carrying what each save needs. */
type HostedRepository = {
	key: string;
	name: string;
	owner: string;
	slug?: string;
	projectId?: number;
	pathNamespace?: string;
};

type HostedData = {
	accounts: { id: string; name: string }[] | undefined;
	loadingAccounts: boolean;
	repositories: HostedRepository[] | undefined;
	loadingRepositories: boolean;
	branches: { name: string }[] | undefined;
	loadingBranches: boolean;
};

const useSelection = () => {
	const form = useFormContext<ApplicationForm>();
	const providerId = useWatch({
		control: form.control,
		name: "hosted.providerId",
	});
	const owner = useWatch({ control: form.control, name: "hosted.owner" });
	const name = useWatch({ control: form.control, name: "hosted.name" });
	const slug = useWatch({ control: form.control, name: "hosted.slug" });
	const projectId = useWatch({
		control: form.control,
		name: "hosted.projectId",
	});
	return { providerId, owner, name, slug, projectId: Number(projectId) || 0 };
};

const GithubSource = () => {
	const { providerId, owner, name } = useSelection();
	const accounts = api.github.githubProviders.useQuery();
	const repositories = api.github.getGithubRepositories.useQuery(
		{ githubId: providerId },
		{ enabled: !!providerId },
	);
	const branches = api.github.getGithubBranches.useQuery(
		{ githubId: providerId, owner, repo: name },
		{ enabled: !!providerId && !!owner && !!name },
	);
	return (
		<HostedFields
			provider="github"
			accounts={accounts.data?.map((a) => ({
				id: a.githubId,
				name: a.gitProvider.name,
			}))}
			loadingAccounts={accounts.isPending}
			repositories={repositories.data?.map((r) => ({
				key: `${r.owner.login}/${r.name}`,
				name: r.name,
				owner: r.owner.login,
			}))}
			loadingRepositories={repositories.isFetching}
			branches={branches.data}
			loadingBranches={branches.isFetching}
		/>
	);
};

const GitlabSource = () => {
	const { providerId, owner, name, projectId } = useSelection();
	const accounts = api.gitlab.gitlabProviders.useQuery();
	const repositories = api.gitlab.getGitlabRepositories.useQuery(
		{ gitlabId: providerId },
		{ enabled: !!providerId },
	);
	const branches = api.gitlab.getGitlabBranches.useQuery(
		{ gitlabId: providerId, owner, repo: name, id: projectId },
		{ enabled: !!providerId && !!owner && !!name },
	);
	return (
		<HostedFields
			provider="gitlab"
			accounts={accounts.data?.map((a) => ({
				id: a.gitlabId,
				name: a.gitProvider.name,
			}))}
			loadingAccounts={accounts.isPending}
			repositories={repositories.data?.map((r) => ({
				// GitLab's "url" here is the project's path with namespace.
				key: r.url,
				name: r.name,
				owner: r.owner.username,
				projectId: r.id,
				pathNamespace: r.url,
			}))}
			loadingRepositories={repositories.isFetching}
			branches={branches.data}
			loadingBranches={branches.isFetching}
		/>
	);
};

const BitbucketSource = () => {
	const { providerId, owner, name, slug } = useSelection();
	const accounts = api.bitbucket.bitbucketProviders.useQuery();
	const repositories = api.bitbucket.getBitbucketRepositories.useQuery(
		{ bitbucketId: providerId },
		{ enabled: !!providerId },
	);
	const branches = api.bitbucket.getBitbucketBranches.useQuery(
		{ bitbucketId: providerId, owner, repo: slug || name },
		{ enabled: !!providerId && !!owner && !!(slug || name) },
	);
	return (
		<HostedFields
			provider="bitbucket"
			accounts={accounts.data?.map((a) => ({
				id: a.bitbucketId,
				name: a.gitProvider.name,
			}))}
			loadingAccounts={accounts.isPending}
			repositories={repositories.data?.map((r) => ({
				key: `${r.owner.username}/${r.slug ?? r.name}`,
				name: r.name,
				owner: r.owner.username,
				slug: r.slug,
			}))}
			loadingRepositories={repositories.isFetching}
			branches={branches.data}
			loadingBranches={branches.isFetching}
		/>
	);
};

const GiteaSource = () => {
	const { providerId, owner, name } = useSelection();
	const accounts = api.gitea.giteaProviders.useQuery();
	const repositories = api.gitea.getGiteaRepositories.useQuery(
		{ giteaId: providerId },
		{ enabled: !!providerId },
	);
	const branches = api.gitea.getGiteaBranches.useQuery(
		{ giteaId: providerId, owner, repositoryName: name },
		{ enabled: !!providerId && !!owner && !!name },
	);
	return (
		<HostedFields
			provider="gitea"
			accounts={accounts.data?.map((a) => ({
				id: a.giteaId,
				name: a.gitProvider.name,
			}))}
			loadingAccounts={accounts.isPending}
			repositories={repositories.data?.map((r) => ({
				key: `${r.owner.username}/${r.name}`,
				name: r.name,
				owner: r.owner.username,
			}))}
			loadingRepositories={repositories.isFetching}
			branches={branches.data}
			loadingBranches={branches.isFetching}
		/>
	);
};

// Each host has its own queries, so each gets a component and only the
// selected one mounts.
export const HostedSource = ({ provider }: { provider: HostedProvider }) => {
	switch (provider) {
		case "github":
			return <GithubSource />;
		case "gitlab":
			return <GitlabSource />;
		case "bitbucket":
			return <BitbucketSource />;
		case "gitea":
			return <GiteaSource />;
	}
};

const HostedFields = ({
	provider,
	accounts,
	loadingAccounts,
	repositories,
	loadingRepositories,
	branches,
	loadingBranches,
}: HostedData & { provider: HostedProvider }) => {
	const form = useFormContext<ApplicationForm>();
	const follow = useFollow();
	const providerId = useWatch({
		control: form.control,
		name: "hosted.providerId",
	});
	const repository = useWatch({
		control: form.control,
		name: "hosted.repository",
	});
	const label = HOSTED_LABEL[provider];

	const selectRepository = (key: string) => {
		const repo = repositories?.find((r) => r.key === key);
		form.setValue("hosted.repository", key, { shouldValidate: true });
		form.setValue("hosted.owner", repo?.owner ?? "");
		form.setValue("hosted.name", repo?.name ?? "");
		form.setValue("hosted.slug", repo?.slug ?? "");
		form.setValue(
			"hosted.projectId",
			repo?.projectId ? String(repo.projectId) : "",
		);
		form.setValue("hosted.pathNamespace", repo?.pathNamespace ?? "");
		form.setValue("hosted.branch", "");
	};

	if (!loadingAccounts && (accounts?.length ?? 0) === 0) {
		return (
			<Alert type="info" header={`No ${label} account is connected`}>
				Connect one in{" "}
				<Link href="/dashboard/settings/git-providers" onFollow={follow}>
					Git providers
				</Link>
				, or pick another source.
			</Alert>
		);
	}

	return (
		<Container>
			<SpaceBetween size="l">
				<Controller
					control={form.control}
					name="hosted.providerId"
					render={({ field, fieldState }) => (
						<FormField
							label={`${label} account`}
							errorText={fieldState.error?.message}
						>
							<SearchSelect
								value={field.value}
								onChange={(value) => {
									field.onChange(value);
									selectRepository("");
								}}
								loading={loadingAccounts}
								invalid={!!fieldState.error}
								options={(accounts ?? []).map((a) => ({
									value: a.id,
									label: a.name,
								}))}
								placeholder="Choose an account"
								searchPlaceholder="Find an account"
								emptyText="No accounts found."
							/>
						</FormField>
					)}
				/>
				<Controller
					control={form.control}
					name="hosted.repository"
					render={({ field, fieldState }) => (
						<FormField label="Repository" errorText={fieldState.error?.message}>
							<SearchSelect
								value={field.value}
								onChange={selectRepository}
								disabled={!providerId}
								loading={loadingRepositories}
								invalid={!!fieldState.error}
								options={(repositories ?? []).map((r) => ({
									value: r.key,
									label: r.name,
									hint: r.owner,
								}))}
								placeholder={
									providerId ? "Choose a repository" : "Choose an account first"
								}
								searchPlaceholder="Find a repository"
								emptyText="No repositories found."
							/>
						</FormField>
					)}
				/>
				<Controller
					control={form.control}
					name="hosted.branch"
					render={({ field, fieldState }) => (
						<FormField
							label="Branch"
							errorText={fieldState.error?.message}
							description="Pushes to this branch can trigger deploys."
						>
							<SearchSelect
								value={field.value}
								onChange={(value) =>
									form.setValue("hosted.branch", value, {
										shouldValidate: true,
									})
								}
								disabled={!repository}
								loading={loadingBranches}
								invalid={!!fieldState.error}
								options={(branches ?? []).map((b) => ({
									value: b.name,
									label: b.name,
								}))}
								placeholder={
									repository ? "Choose a branch" : "Choose a repository first"
								}
								searchPlaceholder="Find a branch"
								emptyText="No branches found."
							/>
						</FormField>
					)}
				/>
				<BuildPathField name="hosted.buildPath" />
			</SpaceBetween>
		</Container>
	);
};

export const BuildPathField = ({
	name,
}: {
	name: "hosted.buildPath" | "git.buildPath";
}) => {
	const form = useFormContext<ApplicationForm>();
	return (
		<RhfInput
			control={form.control}
			name={name}
			label="Build path"
			description="The folder inside the repository to build, for monorepos. Leave as / for the repository root."
		/>
	);
};
