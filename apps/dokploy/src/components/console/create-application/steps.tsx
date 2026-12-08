import {
	Box,
	ChevronRight,
	Clock,
	Container as ContainerIcon,
	GitBranch,
	Globe,
	Link2,
	Unplug,
} from "lucide-react";
import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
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
import { Checkbox } from "~/components/ui/checkbox";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "~/components/ui/collapsible";
import {
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { Textarea } from "~/components/ui/textarea";
import { slugify } from "~/lib/slug";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";
import { type Choice, ChoiceTiles } from "../choice-tiles";
import { Container } from "../container";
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

export const HOST_SERVER_LABEL = "openhost host";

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
	const form = useFormContext<ApplicationForm>();
	return (
		<Container>
			<div className="grid max-w-xl gap-4">
				<FormField
					control={form.control}
					name="name"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Name</FormLabel>
							<FormControl>
								<Input
									placeholder="Frontend"
									autoFocus
									{...field}
									onChange={(e) => {
										field.onChange(e.target.value);
										if (!form.getFieldState("appName").isDirty) {
											form.setValue(
												"appName",
												`${slug}-${slugify(e.target.value.trim())}`,
											);
										}
									}}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="appName"
					render={({ field }) => (
						<FormItem>
							<FormLabel>App name</FormLabel>
							<FormControl>
								<Input
									className="font-mono"
									{...field}
									onChange={(e) =>
										form.setValue("appName", e.target.value, {
											shouldDirty: true,
										})
									}
								/>
							</FormControl>
							<FormDescription>
								Names the Docker service and its containers. Lowercase letters,
								numbers and hyphens; it can't be changed later.
							</FormDescription>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="description"
					render={({ field }) => (
						<FormItem>
							<FormLabel>
								Description{" "}
								<span className="font-normal text-muted-foreground">
									- optional
								</span>
							</FormLabel>
							<FormControl>
								<Textarea rows={2} className="resize-none" {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				{(servers.length > 0 || !showLocalOption) && (
					<FormField
						control={form.control}
						name="serverId"
						render={({ field }) => (
							<FormItem>
								<FormLabel>Server</FormLabel>
								<Select
									value={field.value || (showLocalOption ? "local" : undefined)}
									onValueChange={(value) =>
										field.onChange(value === "local" ? "" : value)
									}
								>
									<FormControl>
										<SelectTrigger>
											<SelectValue placeholder="Choose a server" />
										</SelectTrigger>
									</FormControl>
									<SelectContent>
										{showLocalOption && (
											<SelectItem value="local">{HOST_SERVER_LABEL}</SelectItem>
										)}
										{servers.map((server) => (
											<SelectItem key={server.serverId} value={server.serverId}>
												{server.name}
												<span className="ml-2 text-xs text-muted-foreground">
													{server.ipAddress}
												</span>
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								<FormDescription>
									Where the application is built and runs.
								</FormDescription>
								<FormMessage />
							</FormItem>
						)}
					/>
				)}
			</div>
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
		<div className="flex flex-col gap-4">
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
		</div>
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
	const advanced = useWatch({ control: form.control, name: "advanced" });
	const source = useWatch({ control: form.control, name: "source" });
	const triggerType = useWatch({
		control: form.control,
		name: "hosted.triggerType",
	});
	const onTag = deploysOnTag({ source, hosted: { triggerType } });
	const hasError = !!form.formState.errors.advanced;
	const [open, setOpen] = useState(
		!!advanced.watchPaths.trim() || advanced.enableSubmodules || onTag,
	);
	return (
		<Collapsible open={open || hasError} onOpenChange={setOpen}>
			<Container disableContentPadding>
				<CollapsibleTrigger asChild>
					<button
						type="button"
						className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-bold hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					>
						<ChevronRight
							aria-hidden
							className={cn(
								"size-4 transition-transform",
								(open || hasError) && "rotate-90",
							)}
						/>
						Advanced settings
						<span className="font-normal text-muted-foreground">
							- {source === "github" ? "deploy trigger, " : ""}watch paths and
							submodules
						</span>
					</button>
				</CollapsibleTrigger>
				<CollapsibleContent>
					<div className="grid max-w-xl gap-4 border-t p-4">
						{source === "github" && (
							<FormItem>
								<FormLabel>Deploy automatically on</FormLabel>
								<ChoiceTiles
									ariaLabel="Deploy trigger"
									value={triggerType}
									onChange={(value) =>
										form.setValue("hosted.triggerType", value)
									}
									choices={TRIGGER_CHOICES}
								/>
							</FormItem>
						)}
						{!onTag && (
							<FormField
								control={form.control}
								name="advanced.watchPaths"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Watch paths</FormLabel>
										<FormControl>
											<Textarea
												rows={3}
												spellCheck={false}
												className="font-mono text-xs"
												placeholder={"apps/web/**\npackages/ui/**"}
												{...field}
											/>
										</FormControl>
										<FormDescription>
											Only deploy automatically when a push changes a file
											matching one of these patterns, one per line, relative to
											the repository root. Leave empty to deploy on every push.
										</FormDescription>
										<FormMessage />
									</FormItem>
								)}
							/>
						)}
						<FormField
							control={form.control}
							name="advanced.enableSubmodules"
							render={({ field }) => (
								<FormItem className="flex flex-row items-center gap-3">
									<FormControl>
										<Switch
											checked={field.value}
											onCheckedChange={field.onChange}
										/>
									</FormControl>
									<div>
										<FormLabel>Clone submodules</FormLabel>
										<FormDescription>
											Fetch the repository's Git submodules too. Private
											submodules must be reachable with the same credentials.
										</FormDescription>
									</div>
								</FormItem>
							)}
						/>
					</div>
				</CollapsibleContent>
			</Container>
		</Collapsible>
	);
};

const GitSource = () => {
	const form = useFormContext<ApplicationForm>();
	const { data: sshKeys } = api.sshKey.all.useQuery();
	return (
		<Container>
			<div className="grid max-w-xl gap-4">
				<FormField
					control={form.control}
					name="git.url"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Repository URL</FormLabel>
							<FormControl>
								<Input
									className="font-mono"
									placeholder="https://github.com/acme/web.git"
									{...field}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="git.branch"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Branch</FormLabel>
							<FormControl>
								<Input className="font-mono" {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<BuildPathField name="git.buildPath" />
				<FormField
					control={form.control}
					name="git.sshKeyId"
					render={({ field }) => (
						<FormItem>
							<FormLabel>
								SSH key{" "}
								<span className="font-normal text-muted-foreground">
									- optional
								</span>
							</FormLabel>
							<Select
								value={field.value || "none"}
								onValueChange={(value) =>
									field.onChange(value === "none" ? "" : value)
								}
							>
								<FormControl>
									<SelectTrigger>
										<SelectValue />
									</SelectTrigger>
								</FormControl>
								<SelectContent>
									<SelectItem value="none">None (public repository)</SelectItem>
									{sshKeys?.map((key) => (
										<SelectItem key={key.sshKeyId} value={key.sshKeyId}>
											{key.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<FormDescription>
								Needed for private repositories cloned over SSH.
							</FormDescription>
							<FormMessage />
						</FormItem>
					)}
				/>
			</div>
		</Container>
	);
};

const DockerSource = () => {
	const form = useFormContext<ApplicationForm>();
	return (
		<Container>
			<div className="grid max-w-xl gap-4">
				<FormField
					control={form.control}
					name="docker.image"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Image</FormLabel>
							<FormControl>
								<Input
									className="font-mono"
									placeholder="nginx:1.27"
									{...field}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<p className="text-sm text-muted-foreground">
					For a private registry, add its address and credentials.
				</p>
				<div className="grid gap-4 sm:grid-cols-3">
					<FormField
						control={form.control}
						name="docker.registryUrl"
						render={({ field }) => (
							<FormItem>
								<FormLabel>Registry URL</FormLabel>
								<FormControl>
									<Input placeholder="ghcr.io" {...field} />
								</FormControl>
								<FormMessage />
							</FormItem>
						)}
					/>
					<FormField
						control={form.control}
						name="docker.username"
						render={({ field }) => (
							<FormItem>
								<FormLabel>Username</FormLabel>
								<FormControl>
									<Input autoComplete="off" {...field} />
								</FormControl>
								<FormMessage />
							</FormItem>
						)}
					/>
					<FormField
						control={form.control}
						name="docker.password"
						render={({ field }) => (
							<FormItem>
								<FormLabel>Password</FormLabel>
								<FormControl>
									<Input
										type="password"
										autoComplete="new-password"
										{...field}
									/>
								</FormControl>
								<FormMessage />
							</FormItem>
						)}
					/>
				</div>
			</div>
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

const TextField = ({
	name,
	label,
	description,
	placeholder,
}: {
	name:
		| "build.dockerfile"
		| "build.dockerContextPath"
		| "build.dockerBuildStage"
		| "build.publishDirectory"
		| "build.herokuVersion";
	label: string;
	description?: string;
	placeholder?: string;
}) => {
	const form = useFormContext<ApplicationForm>();
	return (
		<FormField
			control={form.control}
			name={name}
			render={({ field }) => (
				<FormItem>
					<FormLabel>{label}</FormLabel>
					<FormControl>
						<Input className="font-mono" placeholder={placeholder} {...field} />
					</FormControl>
					{description && <FormDescription>{description}</FormDescription>}
					<FormMessage />
				</FormItem>
			)}
		/>
	);
};

const StaticSpaField = () => {
	const form = useFormContext<ApplicationForm>();
	return (
		<FormField
			control={form.control}
			name="build.isStaticSpa"
			render={({ field }) => (
				<FormItem className="flex flex-row items-center gap-3">
					<FormControl>
						<Switch checked={field.value} onCheckedChange={field.onChange} />
					</FormControl>
					<div>
						<FormLabel>Single-page app</FormLabel>
						<FormDescription>
							Sends unknown paths to index.html so client-side routing works.
						</FormDescription>
					</div>
				</FormItem>
			)}
		/>
	);
};

export const BuildStep = () => {
	const form = useFormContext<ApplicationForm>();
	const type = useWatch({ control: form.control, name: "build.type" });
	return (
		<div className="flex flex-col gap-4">
			<ChoiceTiles
				ariaLabel="Build type"
				columns={3}
				value={type}
				onChange={(value) => form.setValue("build.type", value)}
				choices={BUILD_CHOICES}
			/>
			{type !== BuildType.paketo_buildpacks && (
				<Container>
					<div className="grid max-w-xl gap-4">
						{type === BuildType.dockerfile && (
							<>
								<TextField
									name="build.dockerfile"
									label="Dockerfile path"
									placeholder="Dockerfile"
								/>
								<TextField
									name="build.dockerContextPath"
									label="Build context"
									placeholder="."
									description="The folder sent to the Docker build. Defaults to the build path."
								/>
								<TextField
									name="build.dockerBuildStage"
									label="Build stage"
									description="For multi-stage Dockerfiles, the stage to stop at. Optional."
								/>
							</>
						)}
						{type === BuildType.nixpacks && (
							<>
								<TextField
									name="build.publishDirectory"
									label="Publish directory"
									placeholder="dist"
									description="Serve this folder as a static site after the build. Leave empty to run the app."
								/>
								<StaticSpaField />
							</>
						)}
						{type === BuildType.static && <StaticSpaField />}
						{type === BuildType.heroku_buildpacks && (
							<TextField
								name="build.herokuVersion"
								label="Heroku stack"
								placeholder="24"
							/>
						)}
						{type === BuildType.railpack && (
							<FormField
								control={form.control}
								name="build.railpackVersion"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Railpack version</FormLabel>
										<Select value={field.value} onValueChange={field.onChange}>
											<FormControl>
												<SelectTrigger>
													<SelectValue />
												</SelectTrigger>
											</FormControl>
											<SelectContent>
												{RAILPACK_VERSIONS.map((version) => (
													<SelectItem key={version} value={version}>
														{version}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
										<FormMessage />
									</FormItem>
								)}
							/>
						)}
					</div>
				</Container>
			)}
		</div>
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
	const mode = useWatch({ control: form.control, name: "domain.mode" });
	return (
		<div className="flex flex-col gap-4">
			<ChoiceTiles
				ariaLabel="Domain"
				columns={3}
				value={mode}
				onChange={(value) => form.setValue("domain.mode", value)}
				choices={DOMAIN_CHOICES}
			/>
			{mode !== "none" && (
				<Container>
					<div className="grid max-w-xl gap-4">
						{mode === "custom" && (
							<FormField
								control={form.control}
								name="domain.host"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Domain</FormLabel>
										<FormControl>
											<Input
												className="font-mono"
												placeholder="app.example.com"
												{...field}
											/>
										</FormControl>
										<FormDescription>
											Point its DNS at your server before deploying so the
											certificate can be issued.
										</FormDescription>
										<FormMessage />
									</FormItem>
								)}
							/>
						)}
						<FormField
							control={form.control}
							name="domain.port"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Container port</FormLabel>
									<FormControl>
										<Input
											inputMode="numeric"
											className="w-32 font-mono"
											{...field}
										/>
									</FormControl>
									<FormDescription>
										The port your app listens on.
									</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>
						{mode === "custom" && (
							<FormField
								control={form.control}
								name="domain.https"
								render={({ field }) => (
									<FormItem className="flex flex-row items-center gap-3">
										<FormControl>
											<Switch
												checked={field.value}
												onCheckedChange={field.onChange}
											/>
										</FormControl>
										<div>
											<FormLabel>HTTPS</FormLabel>
											<FormDescription>
												Issue a Let's Encrypt certificate and redirect HTTP to
												HTTPS.
											</FormDescription>
										</div>
									</FormItem>
								)}
							/>
						)}
					</div>
				</Container>
			)}
			<Container>
				<FormField
					control={form.control}
					name="env"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Environment variables</FormLabel>
							<FormControl>
								<Textarea
									rows={6}
									spellCheck={false}
									className="font-mono text-xs"
									placeholder={"DATABASE_URL=postgres://…\nNODE_ENV=production"}
									{...field}
								/>
							</FormControl>
							<FormDescription>
								One KEY=value per line. Available at build and run time.
							</FormDescription>
							<FormMessage />
						</FormItem>
					)}
				/>
			</Container>
		</div>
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
				<span className="font-mono text-xs">{paths.join(", ")}</span>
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
		<div className="flex flex-col gap-4">
			<WizardReviewSection
				title="Step 1: Name and server"
				onEdit={() => wizard.goTo("basics")}
			>
				<KeyValueGrid
					items={[
						{ label: "Name", value: values.name },
						{
							label: "App name",
							value: (
								<code className="font-mono text-xs">{values.appName}</code>
							),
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
				<FormField
					control={form.control}
					name="deploy"
					render={({ field }) => (
						<FormItem className="flex flex-row items-start gap-3">
							<FormControl>
								<Checkbox
									checked={field.value && values.source !== "later"}
									disabled={values.source === "later"}
									onCheckedChange={(checked) =>
										field.onChange(checked === true)
									}
									className="mt-0.5"
								/>
							</FormControl>
							<div>
								<FormLabel>Deploy after creating</FormLabel>
								<FormDescription>
									{values.source === "later"
										? "Connect a source on the application's page, then deploy from there."
										: "Starts the first build as soon as the application is set up."}
								</FormDescription>
							</div>
						</FormItem>
					)}
				/>
			</Container>
			<p className="flex items-center gap-2 text-sm text-muted-foreground">
				<Box aria-hidden className="size-4" />
				Apart from the app name, everything here can be changed later from the
				application's page.
			</p>
		</div>
	);
};
