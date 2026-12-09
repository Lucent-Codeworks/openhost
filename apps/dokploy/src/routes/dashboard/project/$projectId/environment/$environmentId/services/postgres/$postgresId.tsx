import SpaceBetween from "@cloudscape-design/components/space-between";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { DatabasePage } from "~/components/dashboard/database/database-page";
import { DatabaseEditor } from "~/components/dashboard/database/editor/database-editor";
import { ShowExternalPostgresCredentials } from "~/components/dashboard/postgres/general/show-external-postgres-credentials";
import { ShowGeneralPostgres } from "~/components/dashboard/postgres/general/show-general-postgres";
import { ShowInternalPostgresCredentials } from "~/components/dashboard/postgres/general/show-internal-postgres-credentials";
import { UpdatePostgres } from "~/components/dashboard/postgres/update-postgres";
import { UseKeyboardNav } from "~/hooks/use-keyboard-nav";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/postgres/$postgresId",
)({
	validateSearch: (search: Record<string, unknown>): { tab?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
	}),
	loader: async ({ context, params }) => {
		const postgres = await context.trpc.postgres.one
			.fetch({ postgresId: params.postgresId })
			.catch(() => null);
		if (!postgres) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: postgres.name,
			projectName: postgres.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Postgresql,
});

function Postgresql() {
	const { postgresId } = Route.useParams();
	const { tab = "general" } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const { data } = api.postgres.one.useQuery({ postgresId });

	return (
		<>
			<UseKeyboardNav forPage="postgres" />
			<DatabasePage
				type="postgres"
				id={postgresId}
				data={data}
				tab={tab}
				onTabChange={(next) => navigate({ search: { tab: next } })}
				edit={(props) => <UpdatePostgres postgresId={postgresId} {...props} />}
				editor={<DatabaseEditor engine="postgres" serviceId={postgresId} />}
				general={
					<SpaceBetween size="l">
						<ShowGeneralPostgres postgresId={postgresId} />
						<ShowInternalPostgresCredentials postgresId={postgresId} />
						<ShowExternalPostgresCredentials postgresId={postgresId} />
					</SpaceBetween>
				}
			/>
		</>
	);
}
