import { createFileRoute, redirect } from "@tanstack/react-router";
import { ConsoleApplication } from "~/components/console/application/console-application";
import { pageTitle } from "~/lib/head";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/application/$applicationId",
)({
	validateSearch: (
		search: Record<string, unknown>,
	): { tab?: string; section?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
		// A part of a tab, used by the console's Advanced tab.
		section: typeof search.section === "string" ? search.section : undefined,
	}),
	loader: async ({ context, params }) => {
		const application = await context.trpc.application.one
			.fetch({ applicationId: params.applicationId })
			.catch(() => null);
		if (!application) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: application.name,
			projectName: application.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Application: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: ConsoleApplication,
});
