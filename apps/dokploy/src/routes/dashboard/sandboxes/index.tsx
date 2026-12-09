import { createFileRoute, redirect } from "@tanstack/react-router";
import { AddSandbox } from "~/components/dashboard/sandbox/add-sandbox";
import { ShowSandboxes } from "~/components/dashboard/sandbox/show-sandboxes";
import { ServerFilter } from "~/components/shared/server-filter";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute("/dashboard/sandboxes/")({
	validateSearch: (search: Record<string, unknown>): { serverId?: string } => ({
		serverId: typeof search.serverId === "string" ? search.serverId : undefined,
	}),
	loader: async ({ context }) => {
		const sandboxes = await context.trpc.sandbox.list.fetch().catch(() => null);
		if (!sandboxes) {
			throw redirect({ to: "/" });
		}
	},
	head: ({ matches }) => pageTitle(matches, "Sandboxes"),
	component: SandboxesPage,
});

function SandboxesPage() {
	const { data: permissions } = api.user.getPermissions.useQuery();

	return (
		<ServerFilter>
			{(serverId) => (
				<ShowSandboxes
					serverId={serverId}
					actions={
						permissions?.sandbox.create && <AddSandbox serverId={serverId} />
					}
				/>
			)}
		</ServerFilter>
	);
}
