import SpaceBetween from "@cloudscape-design/components/space-between";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { DatabasePage } from "~/components/dashboard/database/database-page";
import { RedisEditor } from "~/components/dashboard/redis/editor/redis-editor";
import { ShowExternalRedisCredentials } from "~/components/dashboard/redis/general/show-external-redis-credentials";
import { ShowGeneralRedis } from "~/components/dashboard/redis/general/show-general-redis";
import { ShowInternalRedisCredentials } from "~/components/dashboard/redis/general/show-internal-redis-credentials";
import { UpdateRedis } from "~/components/dashboard/redis/update-redis";
import { UseKeyboardNav } from "~/hooks/use-keyboard-nav";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/redis/$redisId",
)({
	validateSearch: (search: Record<string, unknown>): { tab?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
	}),
	loader: async ({ context, params }) => {
		const redis = await context.trpc.redis.one
			.fetch({ redisId: params.redisId })
			.catch(() => null);
		if (!redis) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: redis.name,
			projectName: redis.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Database: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Redis,
});

function Redis() {
	const { redisId } = Route.useParams();
	const { tab = "general" } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const { data } = api.redis.one.useQuery({ redisId });

	return (
		<>
			<UseKeyboardNav forPage="redis" />
			<DatabasePage
				type="redis"
				id={redisId}
				data={data}
				tab={tab}
				onTabChange={(next) => navigate({ search: { tab: next } })}
				edit={(props) => <UpdateRedis redisId={redisId} {...props} />}
				editor={<RedisEditor redisId={redisId} />}
				general={
					<SpaceBetween size="l">
						<ShowGeneralRedis redisId={redisId} />
						<ShowInternalRedisCredentials redisId={redisId} />
						<ShowExternalRedisCredentials redisId={redisId} />
					</SpaceBetween>
				}
			/>
		</>
	);
}
