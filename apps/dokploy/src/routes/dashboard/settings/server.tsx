import SpaceBetween from "@cloudscape-design/components/space-between";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShowBackups } from "~/components/dashboard/database/backups/show-backups";
import { WebDomain } from "~/components/dashboard/settings/web-domain";
import { WebServer } from "~/components/dashboard/settings/web-server";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute("/dashboard/settings/server")({
	beforeLoad: async ({ context }) => {
		const isCloud = await context.trpc.settings.isCloud.fetch();
		if (isCloud) {
			throw redirect({ to: "/dashboard/home" });
		}
		const user = await context.trpc.user.get.fetch().catch(() => null);
		if ((user?.role ?? "member") === "member") {
			throw redirect({ to: "/dashboard/settings/profile" });
		}
	},
	head: ({ matches }) => pageTitle(matches, "Server"),
	component: Page,
});

function Page() {
	const { data: user } = api.user.get.useQuery();
	return (
		<SpaceBetween size="l">
			<WebDomain />
			<WebServer />
			<ShowBackups
				id={user?.userId ?? ""}
				databaseType="web-server"
				backupType="database"
			/>
		</SpaceBetween>
	);
}
