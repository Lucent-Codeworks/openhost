import { BuildType } from "~/components/dashboard/application/build/show";
import { api } from "~/utils/api";
import {
	type ApplicationForm,
	deploysOnTag,
	isHostedSource,
	parseWatchPaths,
} from "./schema";

type SourceValues = Pick<
	ApplicationForm,
	"source" | "hosted" | "git" | "docker" | "advanced"
>;

/** Saves the source and build settings, for the wizard and the edit forms. */
export const useSaveApplication = () => {
	const saveGithub = api.application.saveGithubProvider.useMutation();
	const saveGit = api.application.saveGitProvider.useMutation();
	const saveGitlab = api.application.saveGitlabProvider.useMutation();
	const saveBitbucket = api.application.saveBitbucketProvider.useMutation();
	const saveGitea = api.application.saveGiteaProvider.useMutation();
	const saveDocker = api.application.saveDockerProvider.useMutation();
	const saveBuildType = api.application.saveBuildType.useMutation();

	const saveSource = async (applicationId: string, values: SourceValues) => {
		const { source, hosted, git, docker, advanced } = values;
		const watchPaths = deploysOnTag(values)
			? []
			: parseWatchPaths(advanced.watchPaths);
		const shared = {
			applicationId,
			watchPaths,
			enableSubmodules: advanced.enableSubmodules,
		};

		if (isHostedSource(source)) {
			switch (source) {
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
		}
		if (source === "git") {
			return saveGit.mutateAsync({
				...shared,
				customGitUrl: git.url.trim(),
				customGitBranch: git.branch,
				customGitBuildPath: git.buildPath,
				customGitSSHKeyId: git.sshKeyId || null,
			});
		}
		if (source === "docker") {
			return saveDocker.mutateAsync({
				applicationId,
				dockerImage: docker.image.trim(),
				registryUrl: docker.registryUrl || null,
				username: docker.username || null,
				password: docker.password || null,
			});
		}
	};

	const saveBuild = (
		applicationId: string,
		build: ApplicationForm["build"],
	) => {
		const is = (type: BuildType) => build.type === type;
		return saveBuildType.mutateAsync({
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
			railpackVersion: is(BuildType.railpack) ? build.railpackVersion : null,
		});
	};

	return { saveSource, saveBuild };
};
