import { createFileRoute } from "@tanstack/react-router";
import { ShowOrganizations } from "~/components/dashboard/organization/show-organizations";

export const Route = createFileRoute("/dashboard/settings/organizations")({
	component: ShowOrganizations,
});
