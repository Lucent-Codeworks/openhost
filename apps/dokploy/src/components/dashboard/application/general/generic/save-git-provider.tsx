import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { VALID_BRANCH_REGEX } from "@dokploy/server/utils/git-branch-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfInput, RhfSelect, RhfToggle } from "~/components/kit/rhf";
import { api } from "~/utils/api";
import { type SourceTarget, useSourceTarget } from "./source-target";
import { WatchPathsField } from "./watch-paths-field";

const schema = z.object({
	buildPath: z.string().min(1, "Path is required"),
	repositoryURL: z.string().min(1, { message: "Repository URL is required" }),
	branch: z
		.string()
		.min(1, "Branch required")
		.regex(VALID_BRANCH_REGEX, "Invalid branch name"),
	sshKey: z.string(),
	watchPaths: z.array(z.string()).optional(),
	enableSubmodules: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

type Props = SourceTarget;

export const SaveGitProvider = (props: Props) => {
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
	const { data: sshKeys } = api.sshKey.allForApps.useQuery();
	const navigate = useNavigate();
	const { mutateAsync, isPending } =
		api.application.saveGitProvider.useMutation();

	const form = useForm<FormValues>({
		defaultValues: {
			branch: "",
			buildPath: "/",
			repositoryURL: "",
			sshKey: "none",
			watchPaths: [],
			enableSubmodules: false,
		},
		resolver: zodResolver(schema),
	});
	const repositoryURL = useWatch({
		control: form.control,
		name: "repositoryURL",
	});

	useEffect(() => {
		const data = service;
		if (data)
			form.reset({
				sshKey: data.customGitSSHKeyId || "none",
				branch: data.customGitBranch || "",
				buildPath: compose
					? compose.composePath
					: application?.customGitBuildPath || "/",
				repositoryURL: data.customGitUrl || "",
				watchPaths: data.watchPaths || [],
				enableSubmodules: data.enableSubmodules ?? false,
			});
	}, [service]);

	const onSubmit = form.handleSubmit(async (values) => {
		await (composeId
			? updateCompose.mutateAsync({
					composeId,
					sourceType: "git",
					composePath: values.buildPath,
					customGitBranch: values.branch,
					customGitUrl: values.repositoryURL,
					customGitSSHKeyId: values.sshKey === "none" ? null : values.sshKey,
					watchPaths: values.watchPaths || [],
					enableSubmodules: values.enableSubmodules,
				})
			: mutateAsync({
					applicationId,
					customGitBranch: values.branch,
					customGitBuildPath: values.buildPath,
					customGitUrl: values.repositoryURL,
					customGitSSHKeyId: values.sshKey === "none" ? null : values.sshKey,
					watchPaths: values.watchPaths || [],
					enableSubmodules: values.enableSubmodules,
				})
		)
			.then(async () => {
				notify("success", { header: "Git repository saved" });
				await refetch();
			})
			.catch(() => {
				notify("error", { header: "Error saving the Git repository" });
			});
	});

	return (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				onSubmit();
			}}
		>
			<SpaceBetween size="m">
				<ColumnLayout columns={2}>
					<RhfInput
						control={form.control}
						name="repositoryURL"
						label="Repository URL"
						placeholder="git@github.com:org/repo.git"
						secondaryControl={
							repositoryURL?.startsWith("https://") && (
								<Button
									href={repositoryURL}
									target="_blank"
									iconName="external"
									iconAlign="right"
								>
									Open
								</Button>
							)
						}
					/>
					{sshKeys && sshKeys.length > 0 ? (
						<RhfSelect
							control={form.control}
							name="sshKey"
							label="SSH key"
							description="Needed for private repositories over SSH."
							options={[
								...sshKeys.map((k) => ({ label: k.name, value: k.sshKeyId })),
								{ label: "None", value: "none" },
							]}
						/>
					) : (
						<FormField
							label="SSH key"
							description="Needed for private repositories over SSH."
						>
							<Button
								formAction="none"
								onClick={() => navigate({ to: "/dashboard/settings/ssh-keys" })}
							>
								Add SSH key
							</Button>
						</FormField>
					)}
					<RhfInput
						control={form.control}
						name="branch"
						label="Branch"
						placeholder="main"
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
						loading={isPending || updateCompose.isPending}
					>
						Save
					</Button>
				</div>
			</SpaceBetween>
		</form>
	);
};
