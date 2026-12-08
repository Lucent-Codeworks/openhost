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
import { RhfInput, RhfToggle } from "~/components/kit/rhf";
import { api } from "~/utils/api";
import { type SourceTarget, useSourceTarget } from "./source-target";
import { WatchPathsField } from "./watch-paths-field";

const BitbucketProviderSchema = z.object({
	buildPath: z.string().min(1, "Path is required").default("/"),
	repository: z
		.object({
			repo: z.string().min(1, "Repo is required"),
			owner: z.string().min(1, "Owner is required"),
			slug: z.string().optional(),
		})
		.required(),
	branch: z
		.string()
		.min(1, "Branch is required")
		.regex(VALID_BRANCH_REGEX, "Invalid branch name"),
	bitbucketId: z.string().min(1, "Bitbucket Provider is required"),
	watchPaths: z.array(z.string()).optional(),
	enableSubmodules: z.boolean().optional(),
});

type BitbucketProvider = z.infer<typeof BitbucketProviderSchema>;

type Props = SourceTarget;

export const SaveBitbucketProvider = (props: Props) => {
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
	const { data: bitbucketProviders } =
		api.bitbucket.bitbucketProviders.useQuery();

	const {
		mutateAsync,
		isPending: isSavingBitbucketProvider,
		error: appSaveError,
	} = api.application.saveBitbucketProvider.useMutation();
	const saveError = appSaveError ?? updateCompose.error;

	const form = useForm({
		defaultValues: {
			buildPath: "/",
			repository: {
				owner: "",
				repo: "",
				slug: "",
			},
			bitbucketId: "",
			branch: "",
			watchPaths: [],
			enableSubmodules: false,
		},
		resolver: zodResolver(BitbucketProviderSchema),
	});

	const repository = form.watch("repository");
	const bitbucketId = form.watch("bitbucketId");

	const {
		data: repositories,
		isLoading: isLoadingRepositories,
		error,
	} = api.bitbucket.getBitbucketRepositories.useQuery(
		{
			bitbucketId,
		},
		{
			enabled: !!bitbucketId,
		},
	);

	const {
		data: branches,
		fetchStatus,
		status,
	} = api.bitbucket.getBitbucketBranches.useQuery(
		{
			owner: repository?.owner,
			repo: repository?.slug || repository?.repo || "",
			bitbucketId,
		},
		{
			enabled:
				!!repository?.owner &&
				!!(repository?.slug || repository?.repo) &&
				!!bitbucketId,
		},
	);

	const isLoadingBranches = status === "pending" && fetchStatus === "fetching";

	useEffect(() => {
		const data = service;
		if (data) {
			form.reset({
				branch: data.bitbucketBranch || "",
				repository: {
					repo: data.bitbucketRepository || "",
					owner: data.bitbucketOwner || "",
					slug: data.bitbucketRepositorySlug || "",
				},
				buildPath: compose
					? compose.composePath
					: application?.bitbucketBuildPath || "/",
				bitbucketId: data.bitbucketId || "",
				watchPaths: data.watchPaths || [],
				enableSubmodules: data.enableSubmodules || false,
			});
		}
	}, [service]);

	const onSubmit = async (data: BitbucketProvider) => {
		await (composeId
			? updateCompose.mutateAsync({
					composeId,
					sourceType: "bitbucket",
					composePath: data.buildPath,
					bitbucketBranch: data.branch,
					bitbucketRepository: data.repository.repo,
					bitbucketRepositorySlug: data.repository.slug || data.repository.repo,
					bitbucketOwner: data.repository.owner,
					bitbucketId: data.bitbucketId,
					watchPaths: data.watchPaths || [],
					enableSubmodules: data.enableSubmodules || false,
				})
			: mutateAsync({
					bitbucketBranch: data.branch,
					bitbucketRepository: data.repository.repo,
					bitbucketRepositorySlug: data.repository.slug || data.repository.repo,
					bitbucketOwner: data.repository.owner,
					bitbucketBuildPath: data.buildPath,
					bitbucketId: data.bitbucketId,
					applicationId,
					watchPaths: data.watchPaths || [],
					enableSubmodules: data.enableSubmodules || false,
				})
		)
			.then(async () => {
				notify("success", { header: "Saved the Bitbucket source" });
				await refetch();
			})
			.catch(() => {
				// The mutation error is shown above the form.
			});
	};

	const accountOptions =
		bitbucketProviders?.map((p) => ({
			value: p.bitbucketId,
			label: p.gitProvider.name,
		})) ?? [];
	const repositoryOptions =
		repositories?.map((repo) => ({
			value: `${repo.owner.username}/${repo.name}`,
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
					<Alert type="error" header="Couldn't load Bitbucket repositories">
						{error.message}
					</Alert>
				)}
				{saveError && (
					<Alert type="error" header="Couldn't save the Bitbucket source">
						{saveError.message}
					</Alert>
				)}
				<Controller
					control={form.control}
					name="bitbucketId"
					render={({ field, fieldState }) => (
						<FormField
							label="Bitbucket account"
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
										slug: "",
									});
									form.setValue("branch", "");
								}}
								options={accountOptions}
								placeholder="Choose a Bitbucket account"
								empty="No Bitbucket accounts connected"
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
										href={`https://bitbucket.org/${field.value.owner}/${field.value.slug || field.value.repo}`}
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
											`${r.owner.username}/${r.name}` ===
											detail.selectedOption.value,
									);
									if (!repo) return;
									form.setValue("repository", {
										owner: repo.owner.username as string,
										repo: repo.name,
										slug: repo.slug,
									});
									form.setValue("branch", "");
								}}
								options={repositoryOptions}
								filteringType="auto"
								filteringPlaceholder="Find a repository"
								placeholder={
									bitbucketId
										? "Choose a repository"
										: "Choose a Bitbucket account first"
								}
								disabled={!bitbucketId}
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
						loading={isSavingBitbucketProvider || updateCompose.isPending}
					>
						Save
					</Button>
				</div>
			</SpaceBetween>
		</form>
	);
};
