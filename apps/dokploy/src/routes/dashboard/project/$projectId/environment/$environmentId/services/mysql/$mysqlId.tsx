import SpaceBetween from "@cloudscape-design/components/space-between";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { DatabasePage } from "~/components/dashboard/database/database-page";
import { DatabaseEditor } from "~/components/dashboard/database/editor/database-editor";
import { ShowExternalMysqlCredentials } from "~/components/dashboard/mysql/general/show-external-mysql-credentials";
import { ShowGeneralMysql } from "~/components/dashboard/mysql/general/show-general-mysql";
import { ShowInternalMysqlCredentials } from "~/components/dashboard/mysql/general/show-internal-mysql-credentials";
import { UpdateMysql } from "~/components/dashboard/mysql/update-mysql";
import { UseKeyboardNav } from "~/hooks/use-keyboard-nav";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/mysql/$mysqlId",
)({
	validateSearch: (search: Record<string, unknown>): { tab?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
	}),
	loader: async ({ context, params }) => {
		const mysql = await context.trpc.mysql.one
			.fetch({ mysqlId: params.mysqlId })
			.catch(() => null);
		if (!mysql) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: mysql.name,
			projectName: mysql.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: MySql,
});

function MySql() {
	const { mysqlId } = Route.useParams();
	const { tab = "general" } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const { data } = api.mysql.one.useQuery({ mysqlId });

	return (
		<>
			<UseKeyboardNav forPage="mysql" />
			<DatabasePage
				type="mysql"
				id={mysqlId}
				data={data}
				tab={tab}
				onTabChange={(next) => navigate({ search: { tab: next } })}
				edit={(props) => <UpdateMysql mysqlId={mysqlId} {...props} />}
				editor={<DatabaseEditor engine="mysql" serviceId={mysqlId} />}
				general={
					<SpaceBetween size="l">
						<ShowGeneralMysql mysqlId={mysqlId} />
						<ShowInternalMysqlCredentials mysqlId={mysqlId} />
						<ShowExternalMysqlCredentials mysqlId={mysqlId} />
					</SpaceBetween>
				}
			/>
		</>
	);
}
