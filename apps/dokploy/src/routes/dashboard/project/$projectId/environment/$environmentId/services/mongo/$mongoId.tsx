import SpaceBetween from "@cloudscape-design/components/space-between";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { DatabasePage } from "~/components/dashboard/database/database-page";
import { MongoEditor } from "~/components/dashboard/mongo/editor/mongo-editor";
import { ShowExternalMongoCredentials } from "~/components/dashboard/mongo/general/show-external-mongo-credentials";
import { ShowGeneralMongo } from "~/components/dashboard/mongo/general/show-general-mongo";
import { ShowInternalMongoCredentials } from "~/components/dashboard/mongo/general/show-internal-mongo-credentials";
import { UpdateMongo } from "~/components/dashboard/mongo/update-mongo";
import { UseKeyboardNav } from "~/hooks/use-keyboard-nav";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/mongo/$mongoId",
)({
	validateSearch: (search: Record<string, unknown>): { tab?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
	}),
	loader: async ({ context, params }) => {
		const mongo = await context.trpc.mongo.one
			.fetch({ mongoId: params.mongoId })
			.catch(() => null);
		if (!mongo) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: mongo.name,
			projectName: mongo.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Mongo,
});

function Mongo() {
	const { mongoId } = Route.useParams();
	const { tab = "general" } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const { data } = api.mongo.one.useQuery({ mongoId });

	return (
		<>
			<UseKeyboardNav forPage="mongodb" />
			<DatabasePage
				type="mongo"
				id={mongoId}
				data={data}
				tab={tab}
				onTabChange={(next) => navigate({ search: { tab: next } })}
				edit={(props) => <UpdateMongo mongoId={mongoId} {...props} />}
				editor={<MongoEditor mongoId={mongoId} />}
				general={
					<SpaceBetween size="l">
						<ShowGeneralMongo mongoId={mongoId} />
						<ShowInternalMongoCredentials mongoId={mongoId} />
						<ShowExternalMongoCredentials mongoId={mongoId} />
					</SpaceBetween>
				}
			/>
		</>
	);
}
