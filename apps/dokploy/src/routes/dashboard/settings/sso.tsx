import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { ToggleEnforceSSO } from "~/components/dashboard/settings/servers/actions/toggle-enforce-sso";
import { ApplicationAuthSettings } from "~/components/dashboard/settings/sso/application-auth-settings";
import { ScimSettings } from "~/components/dashboard/settings/sso/scim-settings";
import { SSOSettings } from "~/components/dashboard/settings/sso/sso-settings";
import { pageTitle } from "~/lib/head";

export const Route = createFileRoute("/dashboard/settings/sso")({
	beforeLoad: async ({ context }) => {
		const user = await context.trpc.user.get.fetch().catch(() => null);
		if ((user?.role ?? "member") === "member") {
			throw redirect({ to: "/dashboard/settings/profile" });
		}
	},
	loader: async ({ context }) => {
		const isCloud = await context.trpc.settings.isCloud.fetch();
		return { isCloud };
	},
	head: ({ matches }) => pageTitle(matches, "SSO"),
	component: Page,
});

function Page() {
	const { isCloud } = Route.useLoaderData();
	return (
		<div className="mx-auto w-full max-w-5xl">
			<SpaceBetween size="l">
				<Header
					variant="h1"
					description="Control how your team signs in, how users are provisioned and which applications require sign-in."
				>
					Single sign-on
				</Header>
				<SSOSettings />
				<ScimSettings />
				<ApplicationAuthSettings />
				{!isCloud && (
					<Container
						header={
							<Header
								variant="h2"
								description="Applies to every organization on this instance. Only the instance owner can change it."
							>
								Self-hosted restrictions
							</Header>
						}
					>
						<ToggleEnforceSSO />
					</Container>
				)}
			</SpaceBetween>
		</div>
	);
}
