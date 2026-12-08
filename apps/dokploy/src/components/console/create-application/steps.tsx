import { Link } from "@tanstack/react-router";
import {
	Box,
	Clock,
	Container as ContainerIcon,
	GitBranch,
	Github,
	Globe,
	Link2,
	Unplug,
} from "lucide-react";
import { useFormContext, useWatch } from "react-hook-form";
import {
	BuildType,
	RAILPACK_VERSIONS,
} from "~/components/dashboard/application/build/show";
import { Checkbox } from "~/components/ui/checkbox";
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
import { api } from "~/utils/api";
import { type Choice, ChoiceTiles } from "../choice-tiles";
import { Container } from "../container";
import { KeyValueGrid } from "../key-value-grid";
import { SearchSelect } from "../search-select";
import { StatusIndicator } from "../status-indicator";
import type { WizardControls } from "../wizard";
import { WizardReviewSection } from "../wizard";
import { type ApplicationForm, buildsFromSource, type Source } from "./schema";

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
		icon: Github,
		description: "Build from a repository in a connected GitHub account.",
	},
	{
		value: "git",
		label: "Git repository",
		icon: GitBranch,
		description: "Build from any Git URL, public or over SSH.",
	},
	{
		value: "docker",
		label: "Docker image",
		icon: ContainerIcon,
		description: "Run an image from Docker Hub or a private registry.",
	},
	{
		value: "later",
		label: "Set up later",
		icon: Clock,
		description:
			"Create the application now and connect GitLab, Bitbucket, Gitea or an upload from its page.",
	},
];

export const SourceStep = () => {
	const form = useFormContext<ApplicationForm>();
	const source = useWatch({ control: form.control, name: "source" });
	return (
		<div className="flex flex-col gap-4">
			<ChoiceTiles
				ariaLabel="Source"
				value={source}
				onChange={(value) => form.setValue("source", value)}
				choices={SOURCE_CHOICES}
			/>
			{source === "github" && <GithubSource />}
			{source === "git" && <GitSource />}
			{source === "docker" && <DockerSource />}
		</div>
	);
};

const GithubSource = () => {
	const form = useFormContext<ApplicationForm>();
	const githubId = useWatch({ control: form.control, name: "github.githubId" });
	const repository = useWatch({
		control: form.control,
		name: "github.repository",
	});
	const [owner = "", repo = ""] = repository.split("/");

	const { data: providers, isPending: loadingProviders } =
		api.github.githubProviders.useQuery();
	const { data: repositories, isFetching: loadingRepositories } =
		api.github.getGithubRepositories.useQuery(
			{ githubId },
			{ enabled: !!githubId },
		);
	const { data: branches, isFetching: loadingBranches } =
		api.github.getGithubBranches.useQuery(
			{ owner, repo, githubId },
			{ enabled: !!githubId && !!owner && !!repo },
		);

	if (!loadingProviders && (providers?.length ?? 0) === 0) {
		return (
			<Container>
				<div className="flex flex-col items-start gap-2 text-sm">
					<StatusIndicator type="info">
						No GitHub account is connected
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
					name="github.githubId"
					render={({ field, fieldState }) => (
						<FormItem>
							<FormLabel>GitHub account</FormLabel>
							<SearchSelect
								value={field.value}
								onChange={(value) => {
									field.onChange(value);
									form.setValue("github.repository", "");
									form.setValue("github.branch", "");
								}}
								loading={loadingProviders}
								invalid={!!fieldState.error}
								options={(providers ?? []).map((provider) => ({
									value: provider.githubId,
									label: provider.gitProvider.name,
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
					name="github.repository"
					render={({ field, fieldState }) => (
						<FormItem>
							<FormLabel>Repository</FormLabel>
							<SearchSelect
								value={field.value}
								onChange={(value) => {
									field.onChange(value);
									form.setValue("github.branch", "");
								}}
								disabled={!githubId}
								loading={loadingRepositories}
								invalid={!!fieldState.error}
								options={(repositories ?? []).map((r) => ({
									value: `${r.owner.login}/${r.name}`,
									label: r.name,
									hint: r.owner.login,
								}))}
								placeholder={
									githubId ? "Choose a repository" : "Choose an account first"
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
					name="github.branch"
					render={({ field, fieldState }) => (
						<FormItem>
							<FormLabel>Branch</FormLabel>
							<SearchSelect
								value={field.value}
								onChange={field.onChange}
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
				<BuildPathField name="github.buildPath" />
			</div>
		</Container>
	);
};

const BuildPathField = ({
	name,
}: {
	name: "github.buildPath" | "git.buildPath";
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
	github: "GitHub",
	git: "Git repository",
	docker: "Docker image",
	later: "Not set up yet",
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
						...(values.source === "github"
							? [
									{ label: "Repository", value: values.github.repository },
									{ label: "Branch", value: values.github.branch },
									{ label: "Build path", value: values.github.buildPath },
								]
							: []),
						...(values.source === "git"
							? [
									{ label: "Repository URL", value: values.git.url },
									{ label: "Branch", value: values.git.branch },
									{ label: "Build path", value: values.git.buildPath },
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
