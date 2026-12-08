import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { BuildType } from "~/components/dashboard/application/build/show";
import { AdvanceBreadcrumb } from "~/components/shared/advance-breadcrumb";
import { Form } from "~/components/ui/form";
import { slugify } from "~/lib/slug";
import { api } from "~/utils/api";
import { notify } from "../notify";
import { PageHeader } from "../page-header";
import { Wizard, type WizardStep } from "../wizard";
import {
	type ApplicationForm,
	applicationDefaults,
	buildsFromSource,
	deploysOnTag,
	type HostedSource,
	isHostedSource,
	makeApplicationSchema,
	parseWatchPaths,
	STEP_FIELDS,
} from "./schema";
import {
	BasicsStep,
	BuildStep,
	HOST_SERVER_LABEL,
	NetworkingStep,
	ReviewStep,
	SourceStep,
} from "./steps";

const ROUTE =
	"/dashboard/project/$projectId/environment/$environmentId/create/application";

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

export const CreateApplicationWizard = () => {
	const { projectId, environmentId } = useParams({ from: ROUTE });
	const navigate = useNavigate();
	const utils = api.useUtils();

	const { data: project } = api.project.one.useQuery({ projectId });
	const { data: environment } = api.environment.one.useQuery({ environmentId });
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: webServerSettings } =
		api.settings.getWebServerSettings.useQuery();
	const { data: servers = [] } = api.server.withSSHKey.useQuery();
	const showLocalOption =
		isCloud === false && !webServerSettings?.remoteServersOnly;

	const slug = slugify(project?.name);
	const schema = useMemo(
		() => makeApplicationSchema({ requireServer: !showLocalOption }),
		[showLocalOption],
	);
	const form = useForm<ApplicationForm>({
		defaultValues: applicationDefaults(slug),
		resolver: zodResolver(schema),
		mode: "onTouched",
	});
	// The project name arrives after the form mounts; prefix the suggested
	// app name with it unless the user has already typed their own.
	useEffect(() => {
		if (slug && !form.getFieldState("appName").isDirty) {
			form.setValue(
				"appName",
				`${slug}-${slugify(form.getValues("name").trim())}`,
			);
		}
	}, [slug, form]);

	const source = useWatch({ control: form.control, name: "source" });
	const serverId = useWatch({ control: form.control, name: "serverId" });
	const serverName =
		servers.find((server) => server.serverId === serverId)?.name ??
		HOST_SERVER_LABEL;

	const create = api.application.create.useMutation();
	const saveGithub = api.application.saveGithubProvider.useMutation();
	const saveGit = api.application.saveGitProvider.useMutation();
	const saveGitlab = api.application.saveGitlabProvider.useMutation();
	const saveBitbucket = api.application.saveBitbucketProvider.useMutation();
	const saveGitea = api.application.saveGiteaProvider.useMutation();
	const saveDocker = api.application.saveDockerProvider.useMutation();
	const saveBuildType = api.application.saveBuildType.useMutation();
	const saveEnvironment = api.application.saveEnvironment.useMutation();
	const generateDomain = api.domain.generateDomain.useMutation();
	const createDomain = api.domain.create.useMutation();
	const deploy = api.application.deploy.useMutation();
	const [submitting, setSubmitting] = useState(false);

	const saveHostedSource = (
		provider: HostedSource,
		applicationId: string,
		hosted: ApplicationForm["hosted"],
		advanced: ApplicationForm["advanced"],
	) => {
		const shared = {
			applicationId,
			watchPaths: deploysOnTag({ source: provider, hosted })
				? []
				: parseWatchPaths(advanced.watchPaths),
			enableSubmodules: advanced.enableSubmodules,
		};
		switch (provider) {
			case "github":
				return saveGithub.mutateAsync({
					...shared,
					githubId: hosted.providerId,
					owner: hosted.owner,
					repository: hosted.name,
					branch: hosted.branch,
					buildPath: hosted.buildPath,
					triggerType: hosted.triggerType,
				});
			case "gitlab":
				return saveGitlab.mutateAsync({
					...shared,
					gitlabId: hosted.providerId,
					gitlabOwner: hosted.owner,
					gitlabRepository: hosted.name,
					gitlabProjectId: Number(hosted.projectId),
					gitlabPathNamespace: hosted.pathNamespace,
					gitlabBranch: hosted.branch,
					gitlabBuildPath: hosted.buildPath,
				});
			case "bitbucket":
				return saveBitbucket.mutateAsync({
					...shared,
					bitbucketId: hosted.providerId,
					bitbucketOwner: hosted.owner,
					bitbucketRepository: hosted.name,
					bitbucketRepositorySlug: hosted.slug || hosted.name,
					bitbucketBranch: hosted.branch,
					bitbucketBuildPath: hosted.buildPath,
				});
			case "gitea":
				return saveGitea.mutateAsync({
					...shared,
					giteaId: hosted.providerId,
					giteaOwner: hosted.owner,
					giteaRepository: hosted.name,
					giteaBranch: hosted.branch,
					giteaBuildPath: hosted.buildPath,
				});
		}
	};

	const validate = (fields: readonly string[]) => () =>
		form.trigger(fields as (keyof ApplicationForm)[], { shouldFocus: true });

	const backToEnvironment = () =>
		navigate({
			to: "/dashboard/project/$projectId/environment/$environmentId",
			params: { projectId, environmentId },
		});

	// The application is created first and then configured step by step. If a
	// later step fails the application still exists, so the user is taken to
	// it with a note of what to finish there, rather than rolling it back.
	const submit = form.handleSubmit(async (values) => {
		setSubmitting(true);
		const id = notify("in-progress", {
			header: `Creating ${values.name}`,
			keepOnNavigate: true,
		});

		let applicationId: string;
		try {
			const application = await create.mutateAsync({
				name: values.name.trim(),
				appName: values.appName,
				description: values.description || undefined,
				serverId: values.serverId || undefined,
				environmentId,
			});
			applicationId = application.applicationId;
		} catch (error) {
			notify("error", {
				id,
				header: `Couldn't create ${values.name}`,
				content: errorMessage(error),
			});
			setSubmitting(false);
			return;
		}

		const failures: string[] = [];
		const attempt = async (label: string, run: () => Promise<unknown>) => {
			try {
				await run();
			} catch (error) {
				failures.push(`${label}: ${errorMessage(error)}`);
			}
		};

		if (isHostedSource(values.source)) {
			const provider = values.source;
			await attempt("Source", () =>
				saveHostedSource(
					provider,
					applicationId,
					values.hosted,
					values.advanced,
				),
			);
		}
		if (values.source === "git") {
			await attempt("Source", () =>
				saveGit.mutateAsync({
					applicationId,
					customGitUrl: values.git.url.trim(),
					customGitBranch: values.git.branch,
					customGitBuildPath: values.git.buildPath,
					customGitSSHKeyId: values.git.sshKeyId || null,
					watchPaths: parseWatchPaths(values.advanced.watchPaths),
					enableSubmodules: values.advanced.enableSubmodules,
				}),
			);
		}
		if (values.source === "docker") {
			await attempt("Source", () =>
				saveDocker.mutateAsync({
					applicationId,
					dockerImage: values.docker.image.trim(),
					registryUrl: values.docker.registryUrl || null,
					username: values.docker.username || null,
					password: values.docker.password || null,
				}),
			);
		}

		if (buildsFromSource(values.source)) {
			const { build } = values;
			const is = (type: BuildType) => build.type === type;
			await attempt("Build settings", () =>
				saveBuildType.mutateAsync({
					applicationId,
					buildType: build.type,
					dockerfile: is(BuildType.dockerfile)
						? build.dockerfile || "Dockerfile"
						: null,
					dockerContextPath: is(BuildType.dockerfile)
						? build.dockerContextPath
						: null,
					dockerBuildStage: is(BuildType.dockerfile)
						? build.dockerBuildStage
						: null,
					publishDirectory: is(BuildType.nixpacks)
						? build.publishDirectory || null
						: null,
					isStaticSpa:
						is(BuildType.nixpacks) || is(BuildType.static)
							? build.isStaticSpa
							: null,
					herokuVersion: is(BuildType.heroku_buildpacks)
						? build.herokuVersion
						: null,
					railpackVersion: is(BuildType.railpack)
						? build.railpackVersion
						: null,
				}),
			);
		}

		if (values.env.trim()) {
			await attempt("Environment variables", () =>
				saveEnvironment.mutateAsync({
					applicationId,
					env: values.env,
					buildArgs: "",
					buildSecrets: "",
					createEnvFile: true,
				}),
			);
		}

		if (values.domain.mode !== "none") {
			await attempt("Domain", async () => {
				const custom = values.domain.mode === "custom";
				const host = custom
					? values.domain.host.trim()
					: await generateDomain.mutateAsync({
							appName: values.appName,
							serverId: values.serverId || undefined,
						});
				const https = custom && values.domain.https;
				await createDomain.mutateAsync({
					applicationId,
					domainType: "application",
					host,
					port: Number(values.domain.port),
					https,
					certificateType: https ? "letsencrypt" : "none",
				});
			});
		}

		const shouldDeploy =
			values.deploy && values.source !== "later" && failures.length === 0;
		if (shouldDeploy) {
			await attempt("Deploy", () =>
				deploy.mutateAsync({ applicationId, title: "Initial deployment" }),
			);
		}

		await utils.environment.one.invalidate({ environmentId });

		if (failures.length > 0) {
			notify("warning", {
				id,
				keepOnNavigate: true,
				header: `${values.name} was created, but some settings weren't saved`,
				content: (
					<ul className="list-disc pl-4">
						{failures.map((failure) => (
							<li key={failure}>{failure}</li>
						))}
					</ul>
				),
			});
		} else {
			notify("success", {
				id,
				keepOnNavigate: true,
				header: shouldDeploy
					? `${values.name} was created and its first deployment has started`
					: `${values.name} was created`,
			});
		}

		await navigate({
			to: "/dashboard/project/$projectId/environment/$environmentId/services/application/$applicationId",
			params: { projectId, environmentId, applicationId },
		});
	});

	const builds = buildsFromSource(source);
	const steps: WizardStep[] = [
		{
			id: "basics",
			title: "Name and server",
			description: "Name the application and choose where it runs.",
			content: (
				<BasicsStep
					slug={slug}
					servers={servers}
					showLocalOption={showLocalOption}
				/>
			),
			validate: validate(STEP_FIELDS.basics),
		},
		{
			id: "source",
			title: "Source",
			description: "Where the application's code or image comes from.",
			content: <SourceStep />,
			validate: validate(STEP_FIELDS.source),
		},
		{
			id: "build",
			title: "Build",
			description: "How the source is turned into an image.",
			skipped: !builds,
			content: <BuildStep />,
			validate: validate(STEP_FIELDS.build),
		},
		{
			id: "networking",
			title: "Networking and environment",
			description:
				"How the application is reached and what it's configured with.",
			optional: true,
			content: <NetworkingStep />,
			validate: validate(STEP_FIELDS.networking),
		},
		{
			id: "review",
			title: "Review and create",
			content: (wizard) => (
				<ReviewStep wizard={wizard} serverName={serverName} />
			),
		},
	];

	return (
		<>
			<AdvanceBreadcrumb />
			<div className="flex w-full flex-col gap-4">
				<PageHeader
					title="Create application"
					description={
						project && environment
							? `In ${project.name} / ${environment.name}`
							: undefined
					}
				/>
				<Form {...form}>
					<form
						onSubmit={(e) => e.preventDefault()}
						aria-label="Create application"
					>
						<Wizard
							steps={steps}
							onCancel={backToEnvironment}
							onSubmit={submit}
							submitLabel="Create application"
							submitting={submitting}
						/>
					</form>
				</Form>
			</div>
		</>
	);
};
