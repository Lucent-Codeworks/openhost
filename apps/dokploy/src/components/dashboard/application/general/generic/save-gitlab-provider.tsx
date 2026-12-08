import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Link from "@cloudscape-design/components/link";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { VALID_BRANCH_REGEX } from "@dokploy/server/utils/git-branch-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfInput, RhfToggle } from "~/components/kit/rhf";
import { api } from "~/utils/api";
import { type SourceTarget, useSourceTarget } from "./source-target";
import { WatchPathsField } from "./watch-paths-field";

const GitlabProviderSchema = z.object({
	buildPath: z.string().min(1, "Path is required").default("/"),
	repository: z
		.object({
			repo: z.string().min(1, "Repo is required"),
			owner: z.string().min(1, "Owner is required"),
			gitlabPathNamespace: z.string().min(1),
			id: z.number().nullable(),
		})
		.required(),
	branch: z
		.string()
		.min(1, "Branch is required")
		.regex(VALID_BRANCH_REGEX, "Invalid branch name"),
	gitlabId: z.string().min(1, "Gitlab Provider is required"),
	watchPaths: z.array(z.string()).optional(),
	enableSubmodules: z.boolean().default(false),
});

type GitlabProvider = z.infer<typeof GitlabProviderSchema>;

type Props = SourceTarget;

export const SaveGitlabProvider = (props: Props) => {
	const {
		applicationId,
		composeId,
		application,
		compose,
		service,
		refetch,
		updateCompose,
		pathField,
	} = useSourceTarget(props);
	const { data: gitlabProviders } = api.gitlab.gitlabProviders.useQuery();

	const {
		mutateAsync,
		isPending: isSavingGitlabProvider,
		error: appSaveError,
	} = api.application.saveGitlabProvider.useMutation();
	const saveError = appSaveError ?? updateCompose.error;

	const form = useForm({
		defaultValues: {
			buildPath: "/",
			repository: {
				owner: "",
				repo: "",
				gitlabPathNamespace: "",
				id: null,
			},
			gitlabId: "",
			branch: "",
			enableSubmodules: false,
		},
		resolver: zodResolver(GitlabProviderSchema),
	});

	const repository = form.watch("repository");
	const gitlabId = form.watch("gitlabId");

	const gitlabUrl = useMemo(() => {
		const url = gitlabProviders?.find(
			(provider) => provider.gitlabId === gitlabId,
		)?.gitlabUrl;

		const gitlabUrl = url?.replace(/\/$/, "");

		return gitlabUrl || "https://gitlab.com";
	}, [gitlabId, gitlabProviders]);

	const {
		data: repositories,
		isLoading: isLoadingRepositories,
		error,
	} = api.gitlab.getGitlabRepositories.useQuery(
		{
			gitlabId,
		},
		{
			enabled: !!gitlabId,
		},
	);

	const {
		data: branches,
		fetchStatus,
		status,
	} = api.gitlab.getGitlabBranches.useQuery(
		{
			owner: repository?.owner,
			repo: repository?.repo,
			id: repository?.id || 0,
			gitlabId: gitlabId,
		},
		{
			enabled: !!repository?.owner && !!repository?.repo && !!gitlabId,
		},
	);
	const isLoadingBranches = status === "pending" && fetchStatus === "fetching";

	useEffect(() => {
		const data = service;
		if (data) {
			form.reset({
				branch: data.gitlabBranch || "",
				repository: {
					repo: data.gitlabRepository || "",
					owner: data.gitlabOwner || "",
					gitlabPathNamespace: data.gitlabPathNamespace || "",
					id: data.gitlabProjectId,
				},
				buildPath: compose
					? compose.composePath
					: application?.gitlabBuildPath || "/",
				gitlabId: data.gitlabId || "",
				watchPaths: data.watchPaths || [],
				enableSubmodules: data.enableSubmodules ?? false,
			});
		}
	}, [service]);

	const onSubmit = async (data: GitlabProvider) => {
		await (composeId
			? updateCompose.mutateAsync({
					composeId,
					sourceType: "gitlab",
					composePath: data.buildPath,
					gitlabBranch: data.branch,
					gitlabRepository: data.repository.repo,
					gitlabOwner: data.repository.owner,
					gitlabId: data.gitlabId,
					gitlabProjectId: data.repository.id,
					gitlabPathNamespace: data.repository.gitlabPathNamespace,
					watchPaths: data.watchPaths || [],
					enableSubmodules: data.enableSubmodules,
				})
			: mutateAsync({
					gitlabBranch: data.branch,
					gitlabRepository: data.repository.repo,
					gitlabOwner: data.repository.owner,
					gitlabBuildPath: data.buildPath,
					gitlabId: data.gitlabId,
					applicationId,
					gitlabProjectId: data.repository.id,
					gitlabPathNamespace: data.repository.gitlabPathNamespace,
					watchPaths: data.watchPaths || [],
					enableSubmodules: data.enableSubmodules,
				})
		)
			.then(async () => {
				notify("success", { header: "Saved the GitLab source" });
				await refetch();
			})
			.catch(() => {
				// The mutation error is shown above the form.
			});
	};

	const accountOptions =
		gitlabProviders?.map((p) => ({
			value: p.gitlabId,
			label: p.gitProvider.name,
		})) ?? [];
	const repositoryOptions =
		repositories?.map((repo) => ({
			value: repo.url,
			label: repo.name,
			description: repo.owner.username,
		})) ?? [];
	const branchOptions =
		branches?.map((branch) => ({ value: branch.name, label: branch.name })) ??
		[];

	return (
		<form onSubmit={form.handleSubmit(onSubmit)}>
			<SpaceBetween size="l">
				{error && (
					<Alert type="error" header="Couldn't load repositories">
						{error.message}
					</Alert>
				)}
				{saveError && (
					<Alert type="error" header="Couldn't save the GitLab source">
						{saveError.message}
					</Alert>
				)}
				<Controller
					control={form.control}
					name="gitlabId"
					render={({ field, fieldState }) => (
						<FormField
							label="GitLab account"
							errorText={fieldState.error?.message}
							stretch
						>
							<Select
								selectedOption={
									accountOptions.find((o) => o.value === field.value) ?? null
								}
								onChange={({ detail }) => {
									if (!detail.selectedOption.value) return;
									field.onChange(detail.selectedOption.value);
									form.setValue("repository", {
										owner: "",
										repo: "",
										id: null,
										gitlabPathNamespace: "",
									});
									form.setValue("branch", "");
								}}
								options={accountOptions}
								placeholder="Choose a GitLab account"
								empty="No GitLab accounts connected"
							/>
						</FormField>
					)}
				/>
				<Controller
					control={form.control}
					name="repository"
					render={({ field, fieldState }) => (
						<FormField
							label="Repository"
							errorText={
								fieldState.error ? "Repository is required" : undefined
							}
							info={
								field.value.gitlabPathNamespace ? (
									<Link
										variant="info"
										external
										href={`${gitlabUrl}/${field.value.gitlabPathNamespace}`}
									>
										View repository
									</Link>
								) : undefined
							}
							stretch
						>
							<Select
								selectedOption={
									field.value.owner
										? {
												value: field.value.gitlabPathNamespace,
												label: field.value.repo,
												description: field.value.owner,
											}
										: null
								}
								onChange={({ detail }) => {
									const repo = repositories?.find(
										(r) => r.url === detail.selectedOption.value,
									);
									if (!repo) return;
									form.setValue("repository", {
										owner: repo.owner.username as string,
										repo: repo.name,
										id: repo.id,
										gitlabPathNamespace: repo.url,
									});
									form.setValue("branch", "");
								}}
								options={repositoryOptions}
								filteringType="auto"
								filteringPlaceholder="Find a repository"
								placeholder={
									gitlabId
										? "Choose a repository"
										: "Choose a GitLab account first"
								}
								disabled={!gitlabId}
								statusType={isLoadingRepositories ? "loading" : "finished"}
								loadingText="Loading repositories"
								empty="No repositories found"
								invalid={!!fieldState.error}
							/>
						</FormField>
					)}
				/>
				<ColumnLayout columns={2}>
					<Controller
						control={form.control}
						name="branch"
						render={({ field, fieldState }) => (
							<FormField label="Branch" errorText={fieldState.error?.message}>
								<Select
									selectedOption={
										field.value
											? { value: field.value, label: field.value }
											: null
									}
									onChange={({ detail }) =>
										form.setValue("branch", detail.selectedOption.value ?? "")
									}
									options={branchOptions}
									filteringType="auto"
									filteringPlaceholder="Find a branch"
									placeholder={
										repository?.owner
											? "Choose a branch"
											: "Choose a repository first"
									}
									disabled={!repository?.owner}
									statusType={isLoadingBranches ? "loading" : "finished"}
									loadingText="Loading branches"
									empty="No branches found"
									invalid={!!fieldState.error}
								/>
							</FormField>
						)}
					/>
					<RhfInput
						control={form.control}
						name="buildPath"
						label={pathField.label}
						placeholder={pathField.placeholder}
					/>
				</ColumnLayout>
				<Controller
					control={form.control}
					name="watchPaths"
					render={({ field, fieldState }) => (
						<WatchPathsField
							value={field.value}
							onChange={field.onChange}
							errorText={fieldState.error?.message}
						/>
					)}
				/>
				<RhfToggle
					control={form.control}
					name="enableSubmodules"
					label="Enable submodules"
				/>
				<div className="flex justify-end">
					<Button
						variant="primary"
						loading={isSavingGitlabProvider || updateCompose.isPending}
					>
						Save
					</Button>
				</div>
			</SpaceBetween>
		</form>
	);
};
