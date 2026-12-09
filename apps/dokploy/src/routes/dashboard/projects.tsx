import { createFileRoute } from "@tanstack/react-router";
import { ConsoleProjects } from "~/components/console/projects/console-projects";

export const Route = createFileRoute("/dashboard/projects")({
	validateSearch: (
		search: Record<string, unknown>,
	): { q?: string; serverId?: string; tags?: string[] } => ({
		q: search.q === undefined ? undefined : String(search.q),
		serverId: typeof search.serverId === "string" ? search.serverId : undefined,
		tags: Array.isArray(search.tags)
			? search.tags.filter((tag): tag is string => typeof tag === "string")
			: undefined,
	}),
	loader: async ({ context }) => {
		await Promise.all([
			context.trpc.settings.isCloud.prefetch(),
			context.trpc.user.get.prefetch(),
		]);
	},
	component: ConsoleProjects,
});
