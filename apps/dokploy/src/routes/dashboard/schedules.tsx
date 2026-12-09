import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowSchedules } from "~/components/dashboard/application/schedules/show-schedules";
import { ServerFilter } from "~/components/shared/server-filter";

export const Route = createFileRoute("/dashboard/schedules")({
	validateSearch: (search: Record<string, unknown>): { serverId?: string } => ({
		serverId: typeof search.serverId === "string" ? search.serverId : undefined,
	}),
	beforeLoad: async ({ context }) => {
		const member = await context.trpc.user.get.fetch().catch(() => null);
		if (!member || (member.role !== "owner" && member.role !== "admin")) {
			throw redirect({ to: "/" });
		}
	},
	component: SchedulesPage,
});

function SchedulesPage() {
	return (
		<ServerFilter>
			{(serverId) => (
				<ShowSchedules
					scheduleType={serverId ? "server" : "dokploy-server"}
					id={serverId ?? "dokploy-server"}
				/>
			)}
		</ServerFilter>
	);
}
