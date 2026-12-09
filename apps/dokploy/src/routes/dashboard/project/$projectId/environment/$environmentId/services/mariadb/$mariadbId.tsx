import SpaceBetween from "@cloudscape-design/components/space-between";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { DatabasePage } from "~/components/dashboard/database/database-page";
import { DatabaseEditor } from "~/components/dashboard/database/editor/database-editor";
import { ShowExternalMariadbCredentials } from "~/components/dashboard/mariadb/general/show-external-mariadb-credentials";
import { ShowGeneralMariadb } from "~/components/dashboard/mariadb/general/show-general-mariadb";
import { ShowInternalMariadbCredentials } from "~/components/dashboard/mariadb/general/show-internal-mariadb-credentials";
import { UpdateMariadb } from "~/components/dashboard/mariadb/update-mariadb";
import { UseKeyboardNav } from "~/hooks/use-keyboard-nav";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/mariadb/$mariadbId",
)({
	validateSearch: (search: Record<string, unknown>): { tab?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
	}),
	loader: async ({ context, params }) => {
		const mariadb = await context.trpc.mariadb.one
			.fetch({ mariadbId: params.mariadbId })
			.catch(() => null);
		if (!mariadb) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: mariadb.name,
			projectName: mariadb.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Mariadb,
});

function Mariadb() {
	const { mariadbId } = Route.useParams();
	const { tab = "general" } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const { data } = api.mariadb.one.useQuery({ mariadbId });

	return (
		<>
			<UseKeyboardNav forPage="mariadb" />
			<DatabasePage
				type="mariadb"
				id={mariadbId}
				data={data}
				tab={tab}
				onTabChange={(next) => navigate({ search: { tab: next } })}
				edit={(props) => <UpdateMariadb mariadbId={mariadbId} {...props} />}
				editor={<DatabaseEditor engine="mariadb" serviceId={mariadbId} />}
				general={
					<SpaceBetween size="l">
						<ShowGeneralMariadb mariadbId={mariadbId} />
						<ShowInternalMariadbCredentials mariadbId={mariadbId} />
						<ShowExternalMariadbCredentials mariadbId={mariadbId} />
					</SpaceBetween>
				}
			/>
		</>
	);
}
