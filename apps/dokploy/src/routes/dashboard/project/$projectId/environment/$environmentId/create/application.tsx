import { createFileRoute } from "@tanstack/react-router";
import { CreateApplicationWizard } from "~/components/console/create-application/create-application-wizard";
import { pageTitle } from "~/lib/head";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/create/application",
)({
	head: ({ matches }) => pageTitle(matches, "Create application"),
	component: CreateApplicationWizard,
});
