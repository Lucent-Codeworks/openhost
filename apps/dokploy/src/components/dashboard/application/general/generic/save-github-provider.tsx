import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Link from "@cloudscape-design/components/link";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { VALID_BRANCH_REGEX } from "@dokploy/server/utils/git-branch-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfInput, RhfSelect, RhfToggle } from "~/components/kit/rhf";
import { api } from "~/utils/api";
import { DEFAULT_GITHUB_URL } from "~/utils/github-utils";
import { type SourceTarget, useSourceTarget } from "./source-target";
import { WatchPathsField } from "./watch-paths-field";

const GithubProviderSchema = z.object({
	buildPath: z.string().min(1, "Path is required").default("/"),
	repository: z
		.object({
			repo: z.string().min(1, "Repo is required"),
			owner: z.string().min(1, "Owner is required"),
		})
		.required(),
	branch: z
		.string()
		.min(1, "Branch is required")
		.regex(VALID_BRANCH_REGEX, "Invalid branch name"),
	githubId: z.string().min(1, "Github Provider is required"),
	watchPaths: z.array(z.string()).optional(),
	triggerType: z.enum(["push", "tag"]).default("push"),
	enableSubmodules: z.boolean().default(false),
});

type GithubProvider = z.infer<typeof GithubProviderSchema>;

const TRIGGER_OPTIONS = [
	{ value: "push", label: "On push", description: "Deploy on every push" },
	{
		value: "tag",
		label: "On tag",
		description: "Deploy when a tag is created",
	},
];

type Props = SourceTarget;

export const SaveGithubProvider = (props: Props) => {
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
	const { data: githubProviders } = api.github.githubProviders.useQuery();

	const {
		mutateAsync,
		isPending: isSavingGithubProvider,
		error: appSaveError,
	} = api.application.saveGithubProvider.useMutation();
	const saveError = appSaveError ?? updateCompose.error;

	const form = useForm({
		defaultValues: {
			buildPath: "/",
			repository: {
				owner: "",
				repo: "",
			},
			githubId: "",
			branch: "",
			triggerType: "push",
			enableSubmodules: false,
		},
		resolver: zodResolver(GithubProviderSchema),
	});

	const repository = form.watch("repository");
	const githubId = form.watch("githubId");

	// Enterprise repositories do not live on github.com.
	const providerUrl =
		githubProviders?.find((provider) => provider.githubId === githubId)
			?.githubUrl ?? DEFAULT_GITHUB_URL;
	const triggerType = form.watch("triggerType");

	const { data: repositories, isPending: isLoadingRepositories } =
		api.github.getGithubRepositories.useQuery(
			{
				githubId,
			},
			{
				enabled: !!githubId,
			},
		);

	const {
		data: branches,
		fetchStatus,
		status,
	} = api.github.getGithubBranches.useQuery(
		{
			owner: repository?.owner,
			repo: repository?.repo,
			githubId,
		},
		{
			enabled: !!repository?.owner && !!repository?.repo && !!githubId,
		},
	);
	const isLoadingBranches = status === "pending" && fetchStatus === "fetching";

	useEffect(() => {
		const data = service;
		if (data) {
			form.reset({
				branch: data.branch || "",
				repository: {
					repo: data.repository || "",
					owner: data.owner || "",
				},
				buildPath: compose
					? compose.composePath
					: application?.buildPath || "/",
				githubId: data.githubId || "",
				watchPaths: data.watchPaths || [],
				triggerType: data.triggerType || "push",
				enableSubmodules: data.enableSubmodules ?? false,
			});
		}
	}, [service]);

	const onSubmit = async (data: GithubProvider) => {
		await (composeId
			? updateCompose.mutateAsync({
					composeId,
					sourceType: "github",
					composePath: data.buildPath,
					branch: data.branch,
					repository: data.repository.repo,
					owner: data.repository.owner,
					githubId: data.githubId,
					watchPaths: data.watchPaths || [],
					triggerType: data.triggerType,
					enableSubmodules: data.enableSubmodules,
				})
			: mutateAsync({
					branch: data.branch,
					repository: data.repository.repo,
					applicationId,
					owner: data.repository.owner,
					buildPath: data.buildPath,
					githubId: data.githubId,
					watchPaths: data.watchPaths || [],
					triggerType: data.triggerType,
					enableSubmodules: data.enableSubmodules,
				})
		)
			.then(async () => {
				notify("success", { header: "Saved the GitHub source" });
				await refetch();
			})
			.catch(() => {
				// The mutation error is shown above the form.
			});
	};

	const accountOptions =
		githubProviders?.map((p) => ({
			value: p.githubId,
			label: p.gitProvider.name,
		})) ?? [];
	const repositoryOptions =
		repositories?.map((repo) => ({
			value: `${repo.owner.login}/${repo.name}`,
			label: repo.name,
			description: repo.owner.login,
		})) ?? [];
	const branchOptions =
		branches?.map((branch) => ({ value: branch.name, label: branch.name })) ??
		[];

	return (
		<form onSubmit={form.handleSubmit(onSubmit)}>
			<SpaceBetween size="l">
				{saveError && (
					<Alert type="error" header="Couldn't save the GitHub source">
						{saveError.message}
					</Alert>
				)}
				<Controller
					control={form.control}
					name="githubId"
					render={({ field, fieldState }) => (
						<FormField
							label="GitHub account"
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
									form.setValue("repository", { owner: "", repo: "" });
									form.setValue("branch", "");
								}}
								options={accountOptions}
								placeholder="Choose a GitHub account"
								empty="No GitHub accounts connected"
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
								field.value.owner && field.value.repo ? (
									<Link
										variant="info"
										external
										href={`${providerUrl}/${field.value.owner}/${field.value.repo}`}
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
												value: `${field.value.owner}/${field.value.repo}`,
												label: field.value.repo,
												description: field.value.owner,
											}
										: null
								}
								onChange={({ detail }) => {
									const repo = repositories?.find(
										(r) =>
											`${r.owner.login}/${r.name}` ===
											detail.selectedOption.value,
									);
									if (!repo) return;
									form.setValue("repository", {
										owner: repo.owner.login as string,
										repo: repo.name,
									});
									form.setValue("branch", "");
								}}
								options={repositoryOptions}
								filteringType="auto"
								filteringPlaceholder="Find a repository"
								placeholder={
									githubId
										? "Choose a repository"
										: "Choose a GitHub account first"
								}
								disabled={!githubId}
								statusType={
									githubId && isLoadingRepositories ? "loading" : "finished"
								}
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
				<RhfSelect
					control={form.control}
					name="triggerType"
					label="Trigger type"
					description="Deploy on pushes to the selected branch, or when a new tag is created."
					options={TRIGGER_OPTIONS}
				/>
				{triggerType === "push" && (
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
				)}
				<RhfToggle
					control={form.control}
					name="enableSubmodules"
					label="Enable submodules"
				/>
				<div className="flex justify-end">
					<Button
						variant="primary"
						loading={isSavingGithubProvider || updateCompose.isPending}
					>
						Save
					</Button>
				</div>
			</SpaceBetween>
		</form>
	);
};
