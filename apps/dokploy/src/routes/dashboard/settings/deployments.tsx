import Box from "@cloudscape-design/components/box";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { BuildsConcurrency } from "~/components/dashboard/settings/servers/actions/builds-concurrency";
import { AlertBlock } from "~/components/shared/alert-block";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute("/dashboard/settings/deployments")({
	beforeLoad: async ({ context }) => {
		const user = await context.trpc.user.get.fetch().catch(() => null);
		if ((user?.role ?? "member") === "member") {
			throw redirect({ to: "/dashboard/settings/profile" });
		}
		// Concurrent builds is a self-hosted feature only.
		const isCloud = await context.trpc.settings.isCloud.fetch();
		if (isCloud) {
			throw redirect({ to: "/dashboard/settings/profile" });
		}
	},
	loader: async ({ context }) => {
		await context.trpc.server.all.prefetch();
	},
	head: ({ matches }) => pageTitle(matches, "Deployments"),
	component: Page,
});

function Page() {
	const { data: servers } = api.server.all.useQuery();

	return (
		<SpaceBetween size="l">
			<Header
				variant="h1"
				description="How many deployments can build at the same time on each server. Builds of the same service always run one at a time."
			>
				Concurrent builds
			</Header>
			<AlertBlock type="warning">
				Each concurrent build runs its own builder, so more of them raise CPU,
				memory and disk usage. Set this to what the machine can handle; too high
				a value can exhaust memory and make deployments fail.
			</AlertBlock>
			<Container header={<Header variant="h2">openhost server</Header>}>
				<BuildsConcurrency />
			</Container>
			<Container header={<Header variant="h2">Remote servers</Header>}>
				{servers && servers.length > 0 ? (
					<SpaceBetween size="m">
						{servers.map((server) => (
							<BuildsConcurrency
								key={server.serverId}
								serverId={server.serverId}
								label={server.name}
							/>
						))}
					</SpaceBetween>
				) : (
					<Box textAlign="center" color="text-body-secondary" padding="s">
						No remote servers added yet.
					</Box>
				)}
			</Container>
		</SpaceBetween>
	);
}
