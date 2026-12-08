import Box from "@cloudscape-design/components/box";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	Clock,
	Container as ContainerIcon,
	GitBranch,
	Globe,
	Link2,
	Unplug,
} from "lucide-react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import {
	BuildType,
	RAILPACK_VERSIONS,
} from "~/components/dashboard/application/build/show";
import {
	BitbucketIcon,
	GiteaIcon,
	GithubIcon,
	GitlabIcon,
} from "~/components/icons/data-tools-icons";
import {
	RhfCheckbox,
	RhfCustom,
	RhfInput,
	RhfSelect,
	RhfTextarea,
	RhfToggle,
} from "~/components/kit/rhf";
import { slugify } from "~/lib/slug";
import { api } from "~/utils/api";
import { type Choice, ChoiceTiles } from "../choice-tiles";
import { KeyValueGrid } from "../key-value-grid";
import type { WizardControls } from "../wizard";
import { WizardReviewSection } from "../wizard";
import { BuildPathField, HOSTED_LABEL, HostedSource } from "./hosted-source";
import {
	type ApplicationForm,
	buildsFromSource,
	deploysOnTag,
	emptyHosted,
	isHostedSource,
	parseWatchPaths,
	type Source,
} from "./schema";

export const HOST_SERVER_LABEL = "This server";

// The form stores the host as an empty server id; Select needs a real value.
const HOST_VALUE = "local";

type Server = { serverId: string; name: string; ipAddress: string };

export const BasicsStep = ({
	slug,
	servers,
	showLocalOption,
}: {
	slug: string;
	servers: Server[];
	showLocalOption: boolean;
}) => {
	const { control, getFieldState, setValue } =
		useFormContext<ApplicationForm>();
	const serverOptions = [
		...(showLocalOption
			? [{ value: HOST_VALUE, label: HOST_SERVER_LABEL }]
			: []),
		...servers.map((server) => ({
			value: server.serverId,
			label: server.name,
			description: server.ipAddress,
		})),
	];
	return (
		<Container>
			<SpaceBetween size="l">
				<Controller
					control={control}
					name="name"
					render={({ field, fieldState }) => (
						<FormField label="Name" errorText={fieldState.error?.message}>
							<Input
								value={field.value}
								placeholder="Frontend"
								autoFocus
								onBlur={field.onBlur}
								invalid={!!fieldState.error}
								onChange={({ detail }) => {
									field.onChange(detail.value);
									if (!getFieldState("appName").isDirty) {
										setValue(
											"appName",
											`${slug}-${slugify(detail.value.trim())}`,
										);
									}
								}}
							/>
						</FormField>
					)}
				/>
				<Controller
					control={control}
					name="appName"
					render={({ field, fieldState }) => (
						<FormField
							label="App name"
							description="Names the Docker service and its containers. Lowercase letters, numbers and hyphens; it can't be changed later."
							errorText={fieldState.error?.message}
						>
							<Input
								value={field.value}
								onBlur={field.onBlur}
								invalid={!!fieldState.error}
								onChange={({ detail }) =>
									setValue("appName", detail.value, { shouldDirty: true })
								}
							/>
						</FormField>
					)}
				/>
				<RhfTextarea
					control={control}
					name="description"
					label="Description"
					optional
					rows={2}
				/>
				{(servers.length > 0 || !showLocalOption) && (
					<RhfCustom
						control={control}
						name="serverId"
						label="Server"
						description="Where the application is built and runs."
						render={({ value, onChange, invalid }) => {
							const selected = value || (showLocalOption ? HOST_VALUE : "");
							return (
								<Select
									selectedOption={
										serverOptions.find((o) => o.value === selected) ?? null
									}
									onChange={({ detail }) => {
										const next = detail.selectedOption.value ?? "";
										onChange(next === HOST_VALUE ? "" : next);
									}}
									options={serverOptions}
									placeholder="Choose a server"
									invalid={invalid}
								/>
							);
						}}
					/>
				)}
			</SpaceBetween>
		</Container>
	);
};

const SOURCE_CHOICES: Choice<Source>[] = [
	{
		value: "github",
		label: "GitHub",
		icon: GithubIcon,
		description: "A repository in a connected GitHub account.",
	},
	{
		value: "gitlab",
		label: "GitLab",
		icon: GitlabIcon,
		description: "A project in a connected GitLab account or instance.",
	},
	{
		value: "bitbucket",
		label: "Bitbucket",
		icon: BitbucketIcon,
		description: "A repository in a connected Bitbucket workspace.",
	},
	{
		value: "gitea",
		label: "Gitea",
		icon: GiteaIcon,
		description: "A repository on a connected Gitea server.",
	},
	{
		value: "git",
		label: "Git repository",
		icon: GitBranch,
		description: "Any Git URL, public or over SSH.",
	},
	{
		value: "docker",
		label: "Docker image",
		icon: ContainerIcon,
		description: "An image from Docker Hub or a private registry.",
	},
	{
		value: "later",
		label: "Set up later",
		icon: Clock,
		description:
			"Create the application now and connect a source, or upload one, from its page.",
	},
];

export const SourceStep = ({
	allowLater = true,
}: {
	/** Offer "Set up later"; off when editing an existing application. */
	allowLater?: boolean;
}) => {
	const form = useFormContext<ApplicationForm>();
	const source = useWatch({ control: form.control, name: "source" });
	return (
		<SpaceBetween size="l">
			<ChoiceTiles
				ariaLabel="Source"
				value={source}
				columns={3}
				onChange={(value) => {
					form.setValue("source", value);
					// Accounts and repositories belong to one host, so a different
					// host starts from an empty selection. Going back to the saved
					// host restores what was saved.
					if (value === form.formState.defaultValues?.source) {
						form.resetField("hosted");
					} else {
						form.setValue("hosted", emptyHosted());
					}
				}}
				choices={
					allowLater
						? SOURCE_CHOICES
						: SOURCE_CHOICES.filter((choice) => choice.value !== "later")
				}
			/>
			{isHostedSource(source) && (
				<HostedSource key={source} provider={source} />
			)}
			{source === "git" && <GitSource />}
			{source === "docker" && <DockerSource />}
			{buildsFromSource(source) && <AdvancedSourceSettings />}
		</SpaceBetween>
	);
};

const TRIGGER_CHOICES: Choice<"push" | "tag">[] = [
	{
		value: "push",
		label: "Push to the branch",
		description: "Each push to the branch above deploys it.",
	},
	{
		value: "tag",
		label: "New tag",
		description:
			"Pushing a tag deploys the tagged commit. Manual deploys from the application's page build the branch above.",
	},
];

const AdvancedSourceSettings = () => {
	const form = useFormContext<ApplicationForm>();
	const { control } = form;
	const advanced = useWatch({ control, name: "advanced" });
	const source = useWatch({ control, name: "source" });
	const triggerType = useWatch({ control, name: "hosted.triggerType" });
	const onTag = deploysOnTag({ source, hosted: { triggerType } });
	const hasError = !!form.formState.errors.advanced;
	const startOpen =
		!!advanced.watchPaths.trim() || advanced.enableSubmodules || onTag;
	return (
		<ExpandableSection
			variant="container"
			headerText="Advanced settings"
			headerDescription={`${source === "github" ? "Deploy trigger, w" : "W"}atch paths and submodules`}
			defaultExpanded={startOpen || hasError}
		>
			<SpaceBetween size="l">
				{source === "github" && (
					<FormField label="Deploy automatically on">
						<ChoiceTiles
							ariaLabel="Deploy trigger"
							value={triggerType}
							onChange={(value) => form.setValue("hosted.triggerType", value)}
							choices={TRIGGER_CHOICES}
						/>
					</FormField>
				)}
				{!onTag && (
					<RhfTextarea
						control={control}
						name="advanced.watchPaths"
						label="Watch paths"
						description="Only deploy automatically when a push changes a file matching one of these patterns, one per line, relative to the repository root. Leave empty to deploy on every push."
						rows={3}
						placeholder={"apps/web/**\npackages/ui/**"}
					/>
				)}
				<RhfToggle
					control={control}
					name="advanced.enableSubmodules"
					label="Clone submodules"
					description="Fetch the repository's Git submodules too. Private submodules must be reachable with the same credentials."
				/>
			</SpaceBetween>
		</ExpandableSection>
	);
};

const GitSource = () => {
	const { control } = useFormContext<ApplicationForm>();
	const { data: sshKeys } = api.sshKey.all.useQuery();
	return (
		<Container>
			<SpaceBetween size="l">
				<RhfInput
					control={control}
					name="git.url"
					label="Repository URL"
					placeholder="https://github.com/acme/web.git"
				/>
				<RhfInput control={control} name="git.branch" label="Branch" />
				<BuildPathField name="git.buildPath" />
				<RhfCustom
					control={control}
					name="git.sshKeyId"
					label="SSH key"
					optional
					description="Needed for private repositories cloned over SSH."
					render={({ value, onChange }) => {
						const options = [
							{ value: "", label: "None (public repository)" },
							...(sshKeys ?? []).map((key) => ({
								value: key.sshKeyId,
								label: key.name,
							})),
						];
						return (
							<Select
								selectedOption={
									options.find((o) => o.value === (value ?? "")) ??
									options[0] ??
									null
								}
								onChange={({ detail }) =>
									onChange(detail.selectedOption.value ?? "")
								}
								options={options}
							/>
						);
					}}
				/>
			</SpaceBetween>
		</Container>
	);
};

const DockerSource = () => {
	const { control } = useFormContext<ApplicationForm>();
	return (
		<Container>
			<SpaceBetween size="l">
				<RhfInput
					control={control}
					name="docker.image"
					label="Image"
					placeholder="nginx:1.27"
				/>
				<Box variant="p" color="text-body-secondary">
					For a private registry, add its address and credentials.
				</Box>
				<ColumnLayout columns={3}>
					<RhfInput
						control={control}
						name="docker.registryUrl"
						label="Registry URL"
						placeholder="ghcr.io"
					/>
					<RhfInput
						control={control}
						name="docker.username"
						label="Username"
						autoComplete="off"
					/>
					<RhfInput
						control={control}
						name="docker.password"
						label="Password"
						type="password"
						autoComplete="new-password"
					/>
				</ColumnLayout>
			</SpaceBetween>
		</Container>
	);
};

export const BUILD_TYPE_LABEL: Record<BuildType, string> = {
	[BuildType.nixpacks]: "Nixpacks",
	[BuildType.railpack]: "Railpack",
	[BuildType.dockerfile]: "Dockerfile",
	[BuildType.heroku_buildpacks]: "Heroku Buildpacks",
	[BuildType.paketo_buildpacks]: "Paketo Buildpacks",
	[BuildType.static]: "Static site",
};

const BUILD_CHOICES: Choice<BuildType>[] = [
	{
		value: BuildType.nixpacks,
		label: BUILD_TYPE_LABEL.nixpacks,
		description: "Detects the language and builds an image with no config.",
	},
	{
		value: BuildType.railpack,
		label: BUILD_TYPE_LABEL.railpack,
		description:
			"Railway's successor to Nixpacks; detects the language with no config.",
	},
	{
		value: BuildType.dockerfile,
		label: BUILD_TYPE_LABEL.dockerfile,
		description: "Builds the Dockerfile in your repository.",
	},
	{
		value: BuildType.heroku_buildpacks,
		label: BUILD_TYPE_LABEL.heroku_buildpacks,
		description: "Builds with Heroku's Cloud Native Buildpacks.",
	},
	{
		value: BuildType.paketo_buildpacks,
		label: BUILD_TYPE_LABEL.paketo_buildpacks,
		description: "Builds with the Paketo Cloud Native Buildpacks.",
	},
	{
		value: BuildType.static,
		label: BUILD_TYPE_LABEL.static,
		description: "Serves the files as they are, with no build step.",
	},
];

export const BuildStep = () => {
	const form = useFormContext<ApplicationForm>();
	const { control } = form;
	const type = useWatch({ control, name: "build.type" });
	const spa = (
		<RhfToggle
			control={control}
			name="build.isStaticSpa"
			label="Single-page app"
			description="Sends unknown paths to index.html so client-side routing works."
		/>
	);
	return (
		<SpaceBetween size="l">
			<ChoiceTiles
				ariaLabel="Build type"
				columns={3}
				value={type}
				onChange={(value) => form.setValue("build.type", value)}
				choices={BUILD_CHOICES}
			/>
			{type !== BuildType.paketo_buildpacks && (
				<Container>
					<SpaceBetween size="l">
						{type === BuildType.dockerfile && (
							<>
								<RhfInput
									control={control}
									name="build.dockerfile"
									label="Dockerfile path"
									placeholder="Dockerfile"
								/>
								<RhfInput
									control={control}
									name="build.dockerContextPath"
									label="Build context"
									placeholder="."
									description="The folder sent to the Docker build. Defaults to the build path."
								/>
								<RhfInput
									control={control}
									name="build.dockerBuildStage"
									label="Build stage"
									optional
									description="For multi-stage Dockerfiles, the stage to stop at."
								/>
							</>
						)}
						{type === BuildType.nixpacks && (
							<>
								<RhfInput
									control={control}
									name="build.publishDirectory"
									label="Publish directory"
									placeholder="dist"
									description="Serve this folder as a static site after the build. Leave empty to run the app."
								/>
								{spa}
							</>
						)}
						{type === BuildType.static && spa}
						{type === BuildType.heroku_buildpacks && (
							<RhfInput
								control={control}
								name="build.herokuVersion"
								label="Heroku stack"
								placeholder="24"
							/>
						)}
						{type === BuildType.railpack && (
							<RhfSelect
								control={control}
								name="build.railpackVersion"
								label="Railpack version"
								options={RAILPACK_VERSIONS.map((version) => ({
									value: version,
									label: version,
								}))}
							/>
						)}
					</SpaceBetween>
				</Container>
			)}
		</SpaceBetween>
	);
};

const DOMAIN_CHOICES: Choice<ApplicationForm["domain"]["mode"]>[] = [
	{
		value: "none",
		label: "No domain",
		icon: Unplug,
		description: "Reachable only from other services. Add a domain any time.",
	},
	{
		value: "generated",
		label: "Generated domain",
		icon: Link2,
		description: "A free traefik.me address, handy for testing.",
	},
	{
		value: "custom",
		label: "Custom domain",
		icon: Globe,
		description: "Your own domain, with a free Let's Encrypt certificate.",
	},
];

export const NetworkingStep = () => {
	const form = useFormContext<ApplicationForm>();
	const { control } = form;
	const mode = useWatch({ control, name: "domain.mode" });
	return (
		<SpaceBetween size="l">
			<ChoiceTiles
				ariaLabel="Domain"
				columns={3}
				value={mode}
				onChange={(value) => form.setValue("domain.mode", value)}
				choices={DOMAIN_CHOICES}
			/>
			{mode !== "none" && (
				<Container>
					<SpaceBetween size="l">
						{mode === "custom" && (
							<RhfInput
								control={control}
								name="domain.host"
								label="Domain"
								placeholder="app.example.com"
								description="Point its DNS at your server before deploying so the certificate can be issued."
							/>
						)}
						<RhfInput
							control={control}
							name="domain.port"
							label="Container port"
							inputMode="numeric"
							description="The port your app listens on."
						/>
						{mode === "custom" && (
							<RhfToggle
								control={control}
								name="domain.https"
								label="HTTPS"
								description="Issue a Let's Encrypt certificate and redirect HTTP to HTTPS."
							/>
						)}
					</SpaceBetween>
				</Container>
			)}
			<Container>
				<RhfTextarea
					control={control}
					name="env"
					label="Environment variables"
					description="One KEY=value per line. Available at build and run time."
					rows={6}
					placeholder={"DATABASE_URL=postgres://…\nNODE_ENV=production"}
				/>
			</Container>
		</SpaceBetween>
	);
};

const SOURCE_LABEL: Record<Source, string> = {
	...HOSTED_LABEL,
	git: "Git repository",
	docker: "Docker image",
	later: "Not set up yet",
};

const advancedReview = (values: ApplicationForm) => {
	const { advanced } = values;
	const paths = parseWatchPaths(advanced.watchPaths);
	return [
		{
			label: "Auto-deploy on",
			value: deploysOnTag(values) ? (
				"New tags"
			) : paths.length === 0 ? (
				"Every push"
			) : (
				<Box variant="code">{paths.join(", ")}</Box>
			),
		},
		{
			label: "Submodules",
			value: advanced.enableSubmodules ? "Cloned" : "Not cloned",
		},
	];
};

const countVariables = (env: string) =>
	env.split("\n").filter((line) => /^\s*[^#\s][^=]*=/.test(line)).length;

export const ReviewStep = ({
	wizard,
	serverName,
}: {
	wizard: WizardControls;
	serverName: string;
}) => {
	const form = useFormContext<ApplicationForm>();
	const values = useWatch({ control: form.control }) as ApplicationForm;
	const builds = buildsFromSource(values.source);
	const variables = countVariables(values.env);
	return (
		<SpaceBetween size="l">
			<WizardReviewSection
				title="Step 1: Name and server"
				onEdit={() => wizard.goTo("basics")}
			>
				<KeyValueGrid
					items={[
						{ label: "Name", value: values.name },
						{
							label: "App name",
							value: <Box variant="code">{values.appName}</Box>,
						},
						{ label: "Server", value: serverName },
						{ label: "Description", value: values.description },
					]}
				/>
			</WizardReviewSection>
			<WizardReviewSection
				title="Step 2: Source"
				onEdit={() => wizard.goTo("source")}
			>
				<KeyValueGrid
					items={[
						{ label: "Source", value: SOURCE_LABEL[values.source] },
						...(isHostedSource(values.source)
							? [
									{ label: "Repository", value: values.hosted.repository },
									{ label: "Branch", value: values.hosted.branch },
									{ label: "Build path", value: values.hosted.buildPath },
									...advancedReview(values),
								]
							: []),
						...(values.source === "git"
							? [
									{ label: "Repository URL", value: values.git.url },
									{ label: "Branch", value: values.git.branch },
									{ label: "Build path", value: values.git.buildPath },
									...advancedReview(values),
								]
							: []),
						...(values.source === "docker"
							? [
									{ label: "Image", value: values.docker.image },
									{
										label: "Registry",
										value: values.docker.registryUrl || "Docker Hub",
									},
								]
							: []),
					]}
				/>
			</WizardReviewSection>
			{builds && (
				<WizardReviewSection
					title="Step 3: Build"
					onEdit={() => wizard.goTo("build")}
				>
					<KeyValueGrid
						items={[
							{
								label: "Build type",
								value: BUILD_TYPE_LABEL[values.build.type],
							},
							...(values.build.type === BuildType.dockerfile
								? [{ label: "Dockerfile", value: values.build.dockerfile }]
								: []),
							...(values.build.type === BuildType.nixpacks
								? [
										{
											label: "Publish directory",
											value: values.build.publishDirectory,
										},
									]
								: []),
						]}
					/>
				</WizardReviewSection>
			)}
			<WizardReviewSection
				title={`Step ${builds ? 4 : 3}: Networking and environment`}
				onEdit={() => wizard.goTo("networking")}
			>
				<KeyValueGrid
					items={[
						{
							label: "Domain",
							value:
								values.domain.mode === "none"
									? "None"
									: values.domain.mode === "generated"
										? "Generated traefik.me domain"
										: `${values.domain.https ? "https" : "http"}://${values.domain.host}`,
						},
						...(values.domain.mode !== "none"
							? [{ label: "Container port", value: values.domain.port }]
							: []),
						{
							label: "Environment variables",
							value:
								variables === 0
									? "None"
									: `${variables} variable${variables === 1 ? "" : "s"}`,
						},
					]}
				/>
			</WizardReviewSection>
			<Container>
				<RhfCheckbox
					control={form.control}
					name="deploy"
					label="Deploy after creating"
					disabled={values.source === "later"}
					description={
						values.source === "later"
							? "Connect a source on the application's page, then deploy from there."
							: "Starts the first build as soon as the application is set up."
					}
				/>
			</Container>
			<Box variant="p" color="text-body-secondary">
				Apart from the app name, everything here can be changed later from the
				application's page.
			</Box>
		</SpaceBetween>
	);
};
