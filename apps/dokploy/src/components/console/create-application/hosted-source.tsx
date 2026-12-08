import { Link } from "@tanstack/react-router";
import { useFormContext, useWatch } from "react-hook-form";
import {
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import { api } from "~/utils/api";
import { Container } from "../container";
import { SearchSelect } from "../search-select";
import { StatusIndicator } from "../status-indicator";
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
			<Container>
				<div className="flex flex-col items-start gap-2 text-sm">
					<StatusIndicator type="info">
						No {label} account is connected
					</StatusIndicator>
					<p className="text-muted-foreground">
						Connect one in{" "}
						<Link
							to="/dashboard/settings/git-providers"
							className="text-primary hover:underline"
						>
							Git providers
						</Link>
						, or pick another source.
					</p>
				</div>
			</Container>
		);
	}

	return (
		<Container>
			<div className="grid max-w-xl gap-4">
				<FormField
					control={form.control}
					name="hosted.providerId"
					render={({ field, fieldState }) => (
						<FormItem>
							<FormLabel>{label} account</FormLabel>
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
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="hosted.repository"
					render={({ field, fieldState }) => (
						<FormItem>
							<FormLabel>Repository</FormLabel>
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
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="hosted.branch"
					render={({ field, fieldState }) => (
						<FormItem>
							<FormLabel>Branch</FormLabel>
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
							<FormDescription>
								Pushes to this branch can trigger deploys.
							</FormDescription>
							<FormMessage />
						</FormItem>
					)}
				/>
				<BuildPathField name="hosted.buildPath" />
			</div>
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
		<FormField
			control={form.control}
			name={name}
			render={({ field }) => (
				<FormItem>
					<FormLabel>Build path</FormLabel>
					<FormControl>
						<Input className="font-mono" {...field} />
					</FormControl>
					<FormDescription>
						The folder inside the repository to build, for monorepos. Leave as /
						for the repository root.
					</FormDescription>
					<FormMessage />
				</FormItem>
			)}
		/>
	);
};
