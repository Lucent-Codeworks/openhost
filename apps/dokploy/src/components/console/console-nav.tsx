import Box from "@cloudscape-design/components/box";
import SideNavigation, {
	type SideNavigationProps,
} from "@cloudscape-design/components/side-navigation";
import { useParams, useRouterState } from "@tanstack/react-router";
import { api } from "~/utils/api";
import { isActiveRoute, type SingleNavItem } from "../layouts/side";
import { UpdateServerButton } from "../layouts/update-server";
import { extractServicesFromEnvironment } from "../shared/advance-breadcrumb";
import { groupNavItems, useConsoleMenu } from "./console-menu";
import { useFavorites } from "./favorites";
import { serviceHref } from "./service-link";
import { useFollow } from "./use-follow";

type Item = SideNavigationProps.Item;

const links = (items: SingleNavItem[]): Item[] =>
	items.map((item) => ({ type: "link", text: item.title, href: item.url }));

const useProjectItems = (): Item[] => {
	const params = useParams({ strict: false });
	const projectId = params.projectId ?? "";
	const environmentId = params.environmentId ?? "";
	const { data: project } = api.project.one.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);
	const { data: environment } = api.environment.one.useQuery(
		{ environmentId },
		{ enabled: !!environmentId },
	);
	const services = extractServicesFromEnvironment(environment);

	return [
		{ type: "link", text: "All projects", href: "/dashboard/projects" },
		{ type: "divider" },
		{
			type: "section",
			text: project?.name ?? "Project",
			defaultExpanded: true,
			items: (project?.environments ?? []).map((env) => ({
				type: "link",
				text: env.name,
				href: `/dashboard/project/${projectId}/environment/${env.environmentId}`,
			})),
		},
		...(environmentId
			? [
					{
						type: "section" as const,
						text: environment ? `Services · ${environment.name}` : "Services",
						defaultExpanded: true,
						items: services.map((service) => ({
							type: "link" as const,
							text: service.name,
							href: serviceHref(projectId, environmentId, service),
						})),
					},
				]
			: []),
	];
};

export const ConsoleNav = () => {
	const follow = useFollow();
	const pathname = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
	const { home, settings } = useConsoleMenu();
	const { favorites } = useFavorites();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: version } = api.settings.getDokployVersion.useQuery();
	const projectItems = useProjectItems();

	const inSettings = pathname.startsWith("/dashboard/settings");
	const inProject = pathname.startsWith("/dashboard/project/");
	const allItems = groupNavItems([...home, ...settings]).flatMap(
		(g) => g.items,
	);
	const favoriteItems = favorites
		.map((url) => allItems.find((item) => item.url === url))
		.filter((item): item is SingleNavItem => !!item);

	const sections: Item[] = groupNavItems(inSettings ? settings : home).map(
		(group) => ({
			type: "section",
			text: group.title,
			defaultExpanded: true,
			items: links(group.items),
		}),
	);

	const items: Item[] = inProject
		? projectItems
		: [
				...(inSettings
					? [
							{
								type: "link" as const,
								text: "Back to resources",
								href: "/dashboard/home",
							},
							{ type: "divider" as const },
						]
					: []),
				...(!inSettings && favoriteItems.length > 0
					? [
							{
								type: "section" as const,
								text: "Favorites",
								defaultExpanded: true,
								items: links(favoriteItems),
							},
						]
					: []),
				...sections,
			];

	if (!inSettings) {
		items.push(
			{ type: "divider" },
			{ type: "link", text: "Settings", href: "/dashboard/settings/profile" },
		);
	}

	// Project pages link to exact paths; elsewhere a nested page (a settings
	// sub-route, say) highlights its closest menu entry.
	const activeHref = inProject
		? pathname
		: (allItems.find((item) => isActiveRoute({ itemUrl: item.url, pathname }))
				?.url ?? pathname);

	return (
		<>
			<SideNavigation activeHref={activeHref} onFollow={follow} items={items} />
			<Box padding={{ horizontal: "l", vertical: "m" }}>
				{!isCloud && permissions?.organization.update && <UpdateServerButton />}
				{version && (
					<Box variant="small" color="text-body-secondary">
						Version {version}
					</Box>
				)}
			</Box>
		</>
	);
};
