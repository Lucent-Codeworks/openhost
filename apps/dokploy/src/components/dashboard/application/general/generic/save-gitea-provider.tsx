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

interface GiteaRepository {
	name: string;
	url: string;
	id: number;
	owner: {
		username: string;
	};
}

interface GiteaBranch {
	name: string;
	commit: {
		id: string;
	};
}

const GiteaProviderSchema = z.object({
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
	giteaId: z.string().min(1, "Gitea Provider is required"),
	watchPaths: z.array(z.string()).default([]),
	enableSubmodules: z.boolean().optional(),
});

type GiteaProvider = z.infer<typeof GiteaProviderSchema>;

type Props = SourceTarget;

export const SaveGiteaProvider = (props: Props) => {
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
	const { data: giteaProviders } = api.gitea.giteaProviders.useQuery();

	const {
		mutateAsync,
		isPending: isSavingGiteaProvider,
		error: appSaveError,
	} = api.application.saveGiteaProvider.useMutation();
	const saveError = appSaveError ?? updateCompose.error;

	const form = useForm({
		defaultValues: {
			buildPath: "/",
			repository: {
				owner: "",
				repo: "",
			},
			giteaId: "",
			branch: "",
			watchPaths: [],
			enableSubmodules: false,
		},
		resolver: zodResolver(GiteaProviderSchema),
	});

	const repository = form.watch("repository");
	const giteaId = form.watch("giteaId");

	const { data: giteaUrl } = api.gitea.getGiteaUrl.useQuery(
		{ giteaId },
		{
			enabled: !!giteaId,
		},
	);

	const {
		data: repositories,
		isLoading: isLoadingRepositories,
		error,
	} = api.gitea.getGiteaRepositories.useQuery(
		{
			giteaId,
		},
		{
			enabled: !!giteaId,
		},
	);

	const {
		data: branches,
		fetchStatus,
		status,
	} = api.gitea.getGiteaBranches.useQuery(
		{
			owner: repository?.owner,
			repositoryName: repository?.repo,
			giteaId: giteaId,
		},
		{
			enabled: !!repository?.owner && !!repository?.repo && !!giteaId,
		},
	);

	const isLoadingBranches = status === "pending" && fetchStatus === "fetching";

	useEffect(() => {
		const data = service;
		if (data) {
			form.reset({
				branch: data.giteaBranch || "",
				repository: {
					repo: data.giteaRepository || "",
					owner: data.giteaOwner || "",
				},
				buildPath: compose
					? compose.composePath
					: application?.giteaBuildPath || "/",
				giteaId: data.giteaId || "",
				watchPaths: data.watchPaths || [],
				enableSubmodules: data.enableSubmodules || false,
			});
		}
	}, [service]);

	const onSubmit = async (data: GiteaProvider) => {
		await (composeId
			? updateCompose.mutateAsync({
					composeId,
					sourceType: "gitea",
					composePath: data.buildPath,
					giteaBranch: data.branch,
					giteaRepository: data.repository.repo,
					giteaOwner: data.repository.owner,
					giteaId: data.giteaId,
					watchPaths: data.watchPaths,
					enableSubmodules: data.enableSubmodules || false,
				})
			: mutateAsync({
					giteaBranch: data.branch,
					giteaRepository: data.repository.repo,
					giteaOwner: data.repository.owner,
					giteaBuildPath: data.buildPath,
					giteaId: data.giteaId,
					applicationId,
					watchPaths: data.watchPaths,
					enableSubmodules: data.enableSubmodules || false,
				})
		)
			.then(async () => {
				notify("success", { header: "Saved the Gitea source" });
				await refetch();
			})
			.catch(() => {
				// The mutation error is shown above the form.
			});
	};

	const accountOptions =
		giteaProviders?.map((p) => ({
			value: p.giteaId,
			label: p.gitProvider.name,
		})) ?? [];
	const repositoryOptions =
		repositories?.map((repo: GiteaRepository) => ({
			value: `${repo.owner.username}/${repo.name}`,
			label: repo.name,
			description: repo.owner.username,
		})) ?? [];
	const branchOptions =
		branches?.map((branch: GiteaBranch) => ({
			value: branch.name,
			label: branch.name,
		})) ?? [];

	return (
		<form onSubmit={form.handleSubmit(onSubmit)}>
			<SpaceBetween size="l">
				{error && (
					<Alert type="error" header="Couldn't load repositories">
						{error.message}
					</Alert>
				)}
				{saveError && (
					<Alert type="error" header="Couldn't save the Gitea source">
						{saveError.message}
					</Alert>
				)}
				<Controller
					control={form.control}
					name="giteaId"
					render={({ field, fieldState }) => (
						<FormField
							label="Gitea account"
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
								placeholder="Choose a Gitea account"
								empty="No Gitea accounts connected"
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
										href={`${giteaUrl}/${field.value.owner}/${field.value.repo}`}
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
										(r: GiteaRepository) =>
											`${r.owner.username}/${r.name}` ===
											detail.selectedOption.value,
									);
									if (!repo) return;
									form.setValue("repository", {
										owner: repo.owner.username as string,
										repo: repo.name,
									});
									form.setValue("branch", "");
								}}
								options={repositoryOptions}
								filteringType="auto"
								filteringPlaceholder="Find a repository"
								placeholder={
									giteaId
										? "Choose a repository"
										: "Choose a Gitea account first"
								}
								disabled={!giteaId}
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
						loading={isSavingGiteaProvider || updateCompose.isPending}
					>
						Save
					</Button>
				</div>
			</SpaceBetween>
		</form>
	);
};
