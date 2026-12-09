import Tabs from "@cloudscape-design/components/tabs";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ShowOverviewBackups } from "~/components/dashboard/overview/show-overview-backups";
import { ShowOverviewDeployments } from "~/components/dashboard/overview/show-overview-deployments";
import { ShowOverviewDomains } from "~/components/dashboard/overview/show-overview-domains";
import { ShowOverviewServices } from "~/components/dashboard/overview/show-overview-services";
import { api } from "~/utils/api";

const DEFAULT_TAB = "services";

export const Route = createFileRoute("/dashboard/overview")({
	validateSearch: (
		search: Record<string, unknown>,
	): { tab?: string; subtab?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
		subtab: typeof search.subtab === "string" ? search.subtab : undefined,
	}),
	beforeLoad: async ({ context }) => {
		const permissions = await context.trpc.user.getPermissions
			.fetch()
			.catch(() => null);
		if (permissions && !permissions.service.read) {
			throw redirect({ to: "/" });
		}
	},
	component: Overview,
});

function Overview() {
	const { tab: queryTab = DEFAULT_TAB } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canSeeBackups =
		!!permissions?.backup.read && !!permissions?.volumeBackup.read;
	const canSeeDomains = !!permissions?.domain.read;
	const canSeeDeployments = !!permissions?.deployment.read;

	const activeTab =
		(queryTab === "backups" && !canSeeBackups) ||
		(queryTab === "domains" && !canSeeDomains) ||
		(queryTab === "deployments" && !canSeeDeployments)
			? DEFAULT_TAB
			: queryTab;

	const setTab = (value: string) => {
		navigate({
			search: ({ tab: _current, subtab: _subtab, ...prev }) =>
				value === DEFAULT_TAB ? prev : { ...prev, tab: value },
			replace: true,
		});
	};

	return (
		<Tabs
			activeTabId={activeTab}
			onChange={({ detail }) => setTab(detail.activeTabId)}
			tabs={[
				{
					id: "services",
					label: "Services",
					content: <ShowOverviewServices />,
				},
				...(canSeeBackups
					? [
							{
								id: "backups",
								label: "Backups",
								content: <ShowOverviewBackups />,
							},
						]
					: []),
				...(canSeeDomains
					? [
							{
								id: "domains",
								label: "Domains",
								content: <ShowOverviewDomains />,
							},
						]
					: []),
				...(canSeeDeployments
					? [
							{
								id: "deployments",
								label: "Deployments",
								content: <ShowOverviewDeployments />,
							},
						]
					: []),
			]}
		/>
	);
}
