import { createFileRoute, redirect } from "@tanstack/react-router";
import { ConsoleEnvironment } from "~/components/console/environment/console-environment";
import type { EnvironmentService } from "~/components/dashboard/project/environment-services";
import { pageTitle } from "~/lib/head";

type Services = EnvironmentService;

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/",
)({
	validateSearch: (
		search: Record<string, unknown>,
	): { q?: string; serverId?: string; types?: string[] } => ({
		q: search.q === undefined ? undefined : String(search.q),
		serverId: typeof search.serverId === "string" ? search.serverId : undefined,
		types: Array.isArray(search.types)
			? search.types.filter((type): type is string => typeof type === "string")
			: undefined,
	}),
	loader: async ({ context, params }) => {
		const project = await context.trpc.project.one
			.fetch({ projectId: params.projectId })
			.catch(() => null);
		if (!project) {
			throw redirect({ to: "/" });
		}
		const environment = await context.trpc.environment.one
			.fetch({ environmentId: params.environmentId })
			.catch(() => null);
		if (!environment) {
			const accessibleEnvironments = await context.trpc.environment.byProjectId
				.fetch({ projectId: params.projectId })
				.catch(() => null);
			if (!accessibleEnvironments) {
				throw redirect({ to: "/" });
			}
			const targetEnv =
				accessibleEnvironments.find((env) => env.isDefault) ||
				accessibleEnvironments[0];
			if (targetEnv) {
				throw redirect({
					to: "/dashboard/project/$projectId/environment/$environmentId",
					params: {
						projectId: params.projectId,
						environmentId: targetEnv.environmentId,
					},
				});
			}
			throw redirect({ to: "/dashboard/home" });
		}
		const environments = await context.trpc.environment.byProjectId
			.fetch({ projectId: params.projectId })
			.catch(() => null);
		if (!environments) {
			throw redirect({ to: "/" });
		}
		return { name: environment.name, projectName: project.name };
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Environment: ${loaderData?.name} | ${loaderData?.projectName}`,
		),
	component: ConsoleEnvironment,
});
