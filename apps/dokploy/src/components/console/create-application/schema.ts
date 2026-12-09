import { z } from "zod";
import { BuildType } from "~/components/dashboard/application/build/show";
import { APP_NAME_MESSAGE, APP_NAME_REGEX } from "~/utils/schema";

export const HOSTED_SOURCES = [
	"github",
	"gitlab",
	"bitbucket",
	"gitea",
] as const;
export type HostedSource = (typeof HOSTED_SOURCES)[number];

export const SOURCES = [...HOSTED_SOURCES, "git", "docker", "later"] as const;
export type Source = (typeof SOURCES)[number];

export const isHostedSource = (source: string): source is HostedSource =>
	(HOSTED_SOURCES as readonly string[]).includes(source);

export const DOMAIN_MODES = ["none", "generated", "custom"] as const;

// Mirrors the server's branch rule so the mistake shows on the field instead
// of as a failed save after the application already exists.
const BRANCH_REGEX = /^[a-zA-Z0-9._\-/#]+$/;
const HOST_REGEX =
	/^(?=.{1,253}$)(?!-)[a-zA-Z0-9-]{1,63}(?<!-)(\.(?!-)[a-zA-Z0-9-]{1,63}(?<!-))+$/;
const GIT_URL_REGEX = /^(https?:\/\/|ssh:\/\/|git@)\S+$/;

const text = z.string();

/**
 * Every field is a plain string or boolean so the object always parses, and
 * the rules live in superRefine: that way a step can validate its own fields
 * while later steps still hold their (possibly empty) defaults.
 */
export const makeApplicationSchema = ({
	requireServer,
}: {
	requireServer: boolean;
}) =>
	z
		.object({
			name: text,
			appName: text,
			description: text,
			serverId: text,
			source: z.enum(SOURCES),
			// Shared by GitHub, GitLab, Bitbucket and Gitea; the repository's
			// owner, name and host-specific ids are copied in when it's picked.
			hosted: z.object({
				providerId: text,
				repository: text,
				owner: text,
				name: text,
				slug: text,
				projectId: text,
				pathNamespace: text,
				branch: text,
				buildPath: text,
				// GitHub only; other hosts always deploy on push.
				triggerType: z.enum(["push", "tag"]),
			}),
			git: z.object({
				url: text,
				branch: text,
				buildPath: text,
				sshKeyId: text,
			}),
			advanced: z.object({
				watchPaths: text,
				enableSubmodules: z.boolean(),
			}),
			docker: z.object({
				image: text,
				registryUrl: text,
				username: text,
				password: text,
			}),
			build: z.object({
				type: z.nativeEnum(BuildType),
				dockerfile: text,
				dockerContextPath: text,
				dockerBuildStage: text,
				publishDirectory: text,
				isStaticSpa: z.boolean(),
				herokuVersion: text,
				railpackVersion: text,
			}),
			domain: z.object({
				mode: z.enum(DOMAIN_MODES),
				host: text,
				port: text,
				https: z.boolean(),
			}),
			env: text,
			deploy: z.boolean(),
		})
		.superRefine((values, ctx) => {
			const require = (ok: boolean, path: string[], message: string) => {
				if (!ok) ctx.addIssue({ code: "custom", path, message });
			};

			require(!!values.name.trim(), ["name"], "Enter a name.");
			require(APP_NAME_REGEX.test(values.appName), [
				"appName",
			], APP_NAME_MESSAGE);
			if (requireServer) {
				require(!!values.serverId, ["serverId"], "Choose a server.");
			}

			if (isHostedSource(values.source)) {
				const { hosted } = values;
				require(!!hosted.providerId, [
					"hosted",
					"providerId",
				], "Choose an account.");
				require(!!hosted.repository, [
					"hosted",
					"repository",
				], "Choose a repository.");
				require(BRANCH_REGEX.test(hosted.branch), [
					"hosted",
					"branch",
				], "Choose a branch.");
				require(hosted.buildPath.startsWith("/"), [
					"hosted",
					"buildPath",
				], "Start the path with /.");
			}
			if (values.source === "git") {
				const { git } = values;
				require(GIT_URL_REGEX.test(git.url.trim()), [
					"git",
					"url",
				], "Enter an https://, ssh:// or git@ repository URL.");
				require(BRANCH_REGEX.test(git.branch), [
					"git",
					"branch",
				], "Enter a valid branch name.");
				require(git.buildPath.startsWith("/"), [
					"git",
					"buildPath",
				], "Start the path with /.");
			}
			if (buildsFromSource(values.source) && !deploysOnTag(values)) {
				const leading = parseWatchPaths(values.advanced.watchPaths).find((p) =>
					p.startsWith("/"),
				);
				// Changed files are matched as repository-relative paths, so a
				// pattern starting with / never matches and auto-deploys would
				// silently stop.
				require(!leading, [
					"advanced",
					"watchPaths",
				], `Remove the leading / from ${leading}; patterns are relative to the repository root.`);
			}
			if (values.source === "docker") {
				require(!!values.docker.image.trim(), [
					"docker",
					"image",
				], "Enter an image, such as nginx:1.27.");
			}

			if (values.domain.mode !== "none") {
				const port = Number(values.domain.port);
				require(Number.isInteger(port) && port >= 1 && port <= 65535, [
					"domain",
					"port",
				], "Enter a port between 1 and 65535.");
			}
			if (values.domain.mode === "custom") {
				require(HOST_REGEX.test(values.domain.host.trim()), [
					"domain",
					"host",
				], "Enter a domain name, such as app.example.com.");
			}
		});

export type ApplicationForm = z.infer<ReturnType<typeof makeApplicationSchema>>;

export const emptyHosted = (): ApplicationForm["hosted"] => ({
	providerId: "",
	repository: "",
	owner: "",
	name: "",
	slug: "",
	projectId: "",
	pathNamespace: "",
	branch: "",
	buildPath: "/",
	triggerType: "push",
});

export const applicationDefaults = (slug: string): ApplicationForm => ({
	name: "",
	appName: `${slug}-`,
	description: "",
	serverId: "",
	source: "github",
	hosted: emptyHosted(),
	git: { url: "", branch: "main", buildPath: "/", sshKeyId: "" },
	advanced: { watchPaths: "", enableSubmodules: false },
	docker: { image: "", registryUrl: "", username: "", password: "" },
	build: {
		type: BuildType.nixpacks,
		dockerfile: "Dockerfile",
		dockerContextPath: "",
		dockerBuildStage: "",
		publishDirectory: "",
		isStaticSpa: false,
		herokuVersion: "24",
		railpackVersion: "0.15.4",
	},
	domain: { mode: "none", host: "", port: "3000", https: true },
	env: "",
	deploy: true,
});

/** The fields each step owns, validated before the wizard moves on. */
export const STEP_FIELDS = {
	basics: ["name", "appName", "description", "serverId"],
	source: [
		"source",
		"hosted.providerId",
		"hosted.repository",
		"hosted.branch",
		"hosted.buildPath",
		"git.url",
		"git.branch",
		"git.buildPath",
		"docker.image",
		"advanced.watchPaths",
	],
	build: ["build"],
	networking: ["domain.mode", "domain.host", "domain.port", "env"],
} as const;

export const buildsFromSource = (source: Source) =>
	source !== "docker" && source !== "later";

export const parseWatchPaths = (value: string) =>
	value
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);

/** Tag deploys ignore watch paths, so they are neither checked nor saved. */
export const deploysOnTag = (values: {
	source: Source;
	hosted: { triggerType: "push" | "tag" };
}) => values.source === "github" && values.hosted.triggerType === "tag";
