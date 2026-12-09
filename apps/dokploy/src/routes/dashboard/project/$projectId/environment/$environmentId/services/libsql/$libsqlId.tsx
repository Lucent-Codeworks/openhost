import SpaceBetween from "@cloudscape-design/components/space-between";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { DatabasePage } from "~/components/dashboard/database/database-page";
import { ShowExternalLibsqlCredentials } from "~/components/dashboard/libsql/general/show-external-libsql-credentials";
import { ShowGeneralLibsql } from "~/components/dashboard/libsql/general/show-general-libsql";
import { ShowInternalLibsqlCredentials } from "~/components/dashboard/libsql/general/show-internal-libsql-credentials";
import { UpdateLibsql } from "~/components/dashboard/libsql/update-libsql";
import { UseKeyboardNav } from "~/hooks/use-keyboard-nav";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/libsql/$libsqlId",
)({
	validateSearch: (search: Record<string, unknown>): { tab?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
	}),
	loader: async ({ context, params }) => {
		const libsql = await context.trpc.libsql.one
			.fetch({ libsqlId: params.libsqlId })
			.catch(() => null);
		if (!libsql) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: libsql.name,
			projectName: libsql.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Libsql,
});

function Libsql() {
	const { libsqlId } = Route.useParams();
	const { tab = "general" } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const { data } = api.libsql.one.useQuery({ libsqlId });

	return (
		<>
			<UseKeyboardNav forPage="libsql" />
			<DatabasePage
				type="libsql"
				id={libsqlId}
				data={data}
				tab={tab}
				onTabChange={(next) => navigate({ search: { tab: next } })}
				edit={(props) => <UpdateLibsql libsqlId={libsqlId} {...props} />}
				general={
					<SpaceBetween size="l">
						<ShowGeneralLibsql libsqlId={libsqlId} />
						<ShowInternalLibsqlCredentials libsqlId={libsqlId} />
						<ShowExternalLibsqlCredentials libsqlId={libsqlId} />
					</SpaceBetween>
				}
			/>
		</>
	);
}
