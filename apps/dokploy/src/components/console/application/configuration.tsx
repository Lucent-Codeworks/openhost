import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Toggle from "@cloudscape-design/components/toggle";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { BuildType } from "~/components/dashboard/application/build/show";
import { SaveDragNDrop } from "~/components/dashboard/application/general/generic/save-drag-n-drop";
import { UnauthorizedGitProvider } from "~/components/dashboard/application/general/generic/unauthorized-git-provider";
import { api, type RouterOutputs } from "~/utils/api";
import { ContainerHeader } from "../container";
import { HOSTED_LABEL } from "../create-application/hosted-source";
import {
	type ApplicationForm,
	applicationDefaults,
	emptyHosted,
	isHostedSource,
	makeApplicationSchema,
	STEP_FIELDS,
} from "../create-application/schema";
import {
	BUILD_TYPE_LABEL,
	BuildStep,
	SourceStep,
} from "../create-application/steps";
import { useSaveApplication } from "../create-application/use-save-application";
import { KeyValueGrid, type KeyValueItem } from "../key-value-grid";
import { notify } from "../notify";
import { StatusIndicator } from "../status-indicator";

type Application = RouterOutputs["application"]["one"];

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

const mono = (value: string | null | undefined) =>
	value ? <Box variant="code">{value}</Box> : null;

const hostedValues = (app: Application): ApplicationForm["hosted"] => {
	const base = emptyHosted();
	switch (app.sourceType) {
		case "github":
			return {
				...base,
				providerId: app.githubId ?? "",
				repository:
					app.owner && app.repository ? `${app.owner}/${app.repository}` : "",
				owner: app.owner ?? "",
				name: app.repository ?? "",
				branch: app.branch ?? "",
				buildPath: app.buildPath || "/",
				triggerType: app.triggerType ?? "push",
			};
		case "gitlab":
			return {
				...base,
				providerId: app.gitlabId ?? "",
				repository: app.gitlabPathNamespace ?? "",
				owner: app.gitlabOwner ?? "",
				name: app.gitlabRepository ?? "",
				projectId: app.gitlabProjectId ? String(app.gitlabProjectId) : "",
				pathNamespace: app.gitlabPathNamespace ?? "",
				branch: app.gitlabBranch ?? "",
				buildPath: app.gitlabBuildPath || "/",
			};
		case "bitbucket": {
			const slug = app.bitbucketRepositorySlug || app.bitbucketRepository;
			return {
				...base,
				providerId: app.bitbucketId ?? "",
				repository:
					app.bitbucketOwner && slug ? `${app.bitbucketOwner}/${slug}` : "",
				owner: app.bitbucketOwner ?? "",
				name: app.bitbucketRepository ?? "",
				slug: app.bitbucketRepositorySlug ?? "",
				branch: app.bitbucketBranch ?? "",
				buildPath: app.bitbucketBuildPath || "/",
			};
		}
		case "gitea":
			return {
				...base,
				providerId: app.giteaId ?? "",
				repository:
					app.giteaOwner && app.giteaRepository
						? `${app.giteaOwner}/${app.giteaRepository}`
						: "",
				owner: app.giteaOwner ?? "",
				name: app.giteaRepository ?? "",
				branch: app.giteaBranch ?? "",
				buildPath: app.giteaBuildPath || "/",
			};
		default:
			return base;
	}
};

/** The wizard's form, filled in from a saved application. */
const formValues = (app: Application): ApplicationForm => {
	const defaults = applicationDefaults("");
	return {
		...defaults,
		name: app.name,
		appName: app.appName,
		description: app.description ?? "",
		serverId: app.serverId ?? "",
		// An uploaded archive can't be edited as a form, so editing an
		// uploaded app starts from a fresh repository choice.
		source: app.sourceType === "drop" ? "github" : app.sourceType,
		hosted: hostedValues(app),
		git: {
			url: app.customGitUrl ?? "",
			branch: app.customGitBranch ?? defaults.git.branch,
			buildPath: app.customGitBuildPath || "/",
			sshKeyId: app.customGitSSHKeyId ?? "",
		},
		advanced: {
			watchPaths: (app.watchPaths ?? []).join("\n"),
			enableSubmodules: app.enableSubmodules,
		},
		docker: {
			image: app.dockerImage ?? "",
			registryUrl: app.registryUrl ?? "",
			username: app.username ?? "",
			password: app.password ?? "",
		},
		build: {
			type: app.buildType as BuildType,
			dockerfile: app.dockerfile ?? defaults.build.dockerfile,
			dockerContextPath: app.dockerContextPath ?? "",
			dockerBuildStage: app.dockerBuildStage ?? "",
			publishDirectory: app.publishDirectory ?? "",
			isStaticSpa: !!app.isStaticSpa,
			herokuVersion: app.herokuVersion ?? defaults.build.herokuVersion,
			railpackVersion: app.railpackVersion ?? defaults.build.railpackVersion,
		},
	};
};

const schema = makeApplicationSchema({ requireServer: false });

/**
 * Edits one section with the wizard's step. It mounts only while editing, so
 * every edit starts from the application as it's saved now.
 */
const SectionEditor = ({
	application,
	title,
	fields,
	save,
	onDone,
	children,
}: {
	application: Application;
	title: string;
	fields: readonly string[];
	save: (values: ApplicationForm) => Promise<unknown>;
	onDone: () => void;
	children: ReactNode;
}) => {
	const utils = api.useUtils();
	const form = useForm<ApplicationForm>({
		defaultValues: formValues(application),
		resolver: zodResolver(schema),
		mode: "onTouched",
	});
	const [saving, setSaving] = useState(false);

	const submit = async () => {
		const valid = await form.trigger(fields as (keyof ApplicationForm)[], {
			shouldFocus: true,
		});
		if (!valid) return;
		setSaving(true);
		try {
			await save(form.getValues());
			await utils.application.one.invalidate({
				applicationId: application.applicationId,
			});
			notify("success", { header: `${title} settings saved` });
			onDone();
		} catch (error) {
			notify("error", {
				header: `Couldn't save the ${title.toLowerCase()} settings`,
				content: errorMessage(error),
			});
		} finally {
			setSaving(false);
		}
	};

	return (
		<FormProvider {...form}>
			<form
				aria-label={`Edit ${title.toLowerCase()} settings`}
				onSubmit={(e) => {
					e.preventDefault();
					void submit();
				}}
			>
				<Form
					header={
						<Header
							variant="h2"
							description="Changes apply from the next deployment."
						>
							Edit {title.toLowerCase()}
						</Header>
					}
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<Button
								formAction="none"
								variant="link"
								onClick={onDone}
								disabled={saving}
							>
								Cancel
							</Button>
							<Button variant="primary" loading={saving}>
								Save changes
							</Button>
						</SpaceBetween>
					}
				>
					<Container>{children}</Container>
				</Form>
			</form>
		</FormProvider>
	);
};

const EditButton = ({ onClick }: { onClick: () => void }) => (
	<Button onClick={onClick}>Edit</Button>
);

const watchPathsItem = (app: Application): KeyValueItem => ({
	label: "Watch paths",
	value: app.watchPaths?.length ? (
		<SpaceBetween size="xxxs">
			{app.watchPaths.map((path) => (
				<Box key={path} variant="code">
					{path}
				</Box>
			))}
		</SpaceBetween>
	) : (
		"Every change"
	),
});

const sourceItems = (app: Application): KeyValueItem[] => {
	const submodules: KeyValueItem = {
		label: "Submodules",
		value: app.enableSubmodules ? "Cloned" : "Not cloned",
	};
	const { sourceType } = app;
	if (isHostedSource(sourceType)) {
		const hosted = hostedValues(app);
		const onTag = sourceType === "github" && hosted.triggerType === "tag";
		return [
			{ label: "Provider", value: HOSTED_LABEL[sourceType] },
			{ label: "Repository", value: mono(hosted.repository) },
			{ label: "Branch", value: mono(hosted.branch) },
			{ label: "Build path", value: mono(hosted.buildPath) },
			...(sourceType === "github"
				? [
						{
							label: "Deploys on",
							value: onTag ? "New tag" : "Push to the branch",
						},
					]
				: []),
			...(onTag ? [] : [watchPathsItem(app)]),
			submodules,
		];
	}
	switch (sourceType) {
		case "git":
			return [
				{ label: "Provider", value: "Git repository" },
				{ label: "Repository URL", value: mono(app.customGitUrl) },
				{ label: "Branch", value: mono(app.customGitBranch) },
				{ label: "Build path", value: mono(app.customGitBuildPath || "/") },
				{
					label: "SSH key",
					value: app.customGitSSHKeyId ? "Configured" : "None",
				},
				watchPathsItem(app),
				submodules,
			];
		case "docker":
			return [
				{ label: "Provider", value: "Docker image" },
				{ label: "Image", value: mono(app.dockerImage) },
				{
					label: "Registry",
					value: app.registryUrl ? mono(app.registryUrl) : "Docker Hub",
				},
				{
					label: "Credentials",
					value: app.username ? `Signed in as ${app.username}` : "None",
				},
			];
		case "drop":
			return [
				{ label: "Provider", value: "Uploaded archive" },
				{ label: "Build path", value: mono(app.dropBuildPath || "/") },
			];
		default:
			return [{ label: "Provider", value: null }];
	}
};

const UploadArchive = ({ applicationId }: { applicationId: string }) => {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button iconName="upload" onClick={() => setOpen(true)}>
				Upload archive
			</Button>
			<Modal
				visible={open}
				onDismiss={() => setOpen(false)}
				size="large"
				header={
					<Header description="Upload a .zip of the code. It's deployed straight away, and the application's source becomes this upload.">
						Upload a source archive
					</Header>
				}
			>
				<SaveDragNDrop applicationId={applicationId} />
			</Modal>
		</>
	);
};

const SourceSection = ({
	application,
	canEdit,
}: {
	application: Application;
	canEdit: boolean;
}) => {
	const utils = api.useUtils();
	const { saveSource } = useSaveApplication();
	const disconnect = api.application.disconnectGitProvider.useMutation();
	const [editing, setEditing] = useState(false);
	const { applicationId, sourceType } = application;

	if (editing) {
		return (
			<SectionEditor
				application={application}
				title="Source"
				fields={STEP_FIELDS.source}
				save={(values) => saveSource(applicationId, values)}
				onDone={() => setEditing(false)}
			>
				<SourceStep allowLater={false} />
			</SectionEditor>
		);
	}

	// The repository belongs to a git account this user can't use, so its
	// details stay hidden and the only option is to disconnect it.
	const unauthorized =
		!application.hasGitProviderAccess &&
		sourceType !== "docker" &&
		sourceType !== "drop";

	const onDisconnect = async () => {
		try {
			await disconnect.mutateAsync({ applicationId });
			await utils.application.one.invalidate({ applicationId });
			notify("success", { header: "Repository disconnected" });
		} catch (error) {
			notify("error", {
				header: "Couldn't disconnect the repository",
				content: errorMessage(error),
			});
		}
	};

	return (
		<Container
			header={
				<ContainerHeader
					title="Source"
					description="Where the application's code or image comes from."
					actions={
						canEdit &&
						!unauthorized && (
							<SpaceBetween direction="horizontal" size="xs">
								<UploadArchive applicationId={applicationId} />
								<EditButton onClick={() => setEditing(true)} />
							</SpaceBetween>
						)
					}
				/>
			}
		>
			{unauthorized ? (
				<SpaceBetween size="s">
					<StatusIndicator type="warning">
						Connected through a git account you don't have access to
					</StatusIndicator>
					<UnauthorizedGitProvider
						service={application}
						onDisconnect={onDisconnect}
					/>
				</SpaceBetween>
			) : (
				<KeyValueGrid columns={4} items={sourceItems(application)} />
			)}
		</Container>
	);
};

const buildItems = (app: Application): KeyValueItem[] => {
	const type = app.buildType as BuildType;
	const items: KeyValueItem[] = [
		{ label: "Build type", value: BUILD_TYPE_LABEL[type] ?? type },
	];
	const spa: KeyValueItem = {
		label: "Single-page app",
		value: app.isStaticSpa ? "Yes" : "No",
	};
	switch (type) {
		case BuildType.dockerfile:
			items.push(
				{ label: "Dockerfile path", value: mono(app.dockerfile) },
				{
					label: "Build context",
					value: mono(app.dockerContextPath) ?? "Build path",
				},
				{ label: "Build stage", value: mono(app.dockerBuildStage) },
			);
			break;
		case BuildType.nixpacks:
			items.push(
				{
					label: "Publish directory",
					value: mono(app.publishDirectory) ?? "None, runs the app",
				},
				spa,
			);
			break;
		case BuildType.static:
			items.push(spa);
			break;
		case BuildType.heroku_buildpacks:
			items.push({ label: "Heroku stack", value: app.herokuVersion });
			break;
		case BuildType.railpack:
			items.push({ label: "Railpack version", value: app.railpackVersion });
			break;
	}
	return items;
};

const BuildSection = ({
	application,
	canEdit,
}: {
	application: Application;
	canEdit: boolean;
}) => {
	const { saveBuild } = useSaveApplication();
	const [editing, setEditing] = useState(false);

	if (editing) {
		return (
			<SectionEditor
				application={application}
				title="Build"
				fields={STEP_FIELDS.build}
				save={(values) => saveBuild(application.applicationId, values.build)}
				onDone={() => setEditing(false)}
			>
				<BuildStep />
			</SectionEditor>
		);
	}

	return (
		<Container
			header={
				<ContainerHeader
					title="Build"
					description="How the source is turned into an image."
					actions={canEdit && <EditButton onClick={() => setEditing(true)} />}
				/>
			}
		>
			<KeyValueGrid columns={4} items={buildItems(application)} />
		</Container>
	);
};

const DeploymentOptions = ({
	application,
	canEdit,
}: {
	application: Application;
	canEdit: boolean;
}) => {
	const utils = api.useUtils();
	const update = api.application.update.useMutation();
	const { applicationId } = application;

	const toggle = async (
		patch: { autoDeploy: boolean } | { cleanCache: boolean },
		label: string,
	) => {
		try {
			await update.mutateAsync({ applicationId, ...patch });
			await utils.application.one.invalidate({ applicationId });
		} catch (error) {
			notify("error", {
				header: `Couldn't update ${label.toLowerCase()}`,
				content: errorMessage(error),
			});
		}
	};

	const options = [
		{
			id: "auto-deploy",
			label: "Auto-deploy",
			description: "Deploy automatically when the source changes.",
			checked: !!application.autoDeploy,
			onChange: (on: boolean) => toggle({ autoDeploy: on }, "Auto-deploy"),
		},
		{
			id: "clean-cache",
			label: "Clean build cache",
			description:
				"Build from scratch every time. Slower, but avoids stale dependencies.",
			checked: !!application.cleanCache,
			onChange: (on: boolean) =>
				toggle({ cleanCache: on }, "Clean build cache"),
		},
	];

	return (
		<Container
			header={
				<ContainerHeader
					title="Deployment options"
					description="Saved as soon as they're switched."
				/>
			}
		>
			<ColumnLayout columns={2}>
				{options.map((option) => (
					<Toggle
						key={option.id}
						checked={option.checked}
						onChange={({ detail }) => option.onChange(detail.checked)}
						disabled={!canEdit || update.isPending}
						description={option.description}
					>
						{option.label}
					</Toggle>
				))}
			</ColumnLayout>
		</Container>
	);
};

export const ApplicationConfiguration = ({
	application,
	canEdit,
}: {
	application: Application;
	canEdit: boolean;
}) => (
	<SpaceBetween size="l">
		<SourceSection application={application} canEdit={canEdit} />
		{/* Images are pulled as they are; there's nothing to build. */}
		{application.sourceType !== "docker" && (
			<BuildSection application={application} canEdit={canEdit} />
		)}
		<DeploymentOptions application={application} canEdit={canEdit} />
	</SpaceBetween>
);
