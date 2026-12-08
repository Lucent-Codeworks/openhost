import { api } from "~/utils/api";
import {
	createMenuForAuthUser,
	type ExternalLink,
	type NavItem,
	type SingleNavItem,
} from "../layouts/side";

export type NavGroup = { title: string; items: SingleNavItem[] };

// The classic menu only knows "home" and "settings"; the console groups the
// same permission-filtered items by what they manage instead.
const CATEGORIES: { title: string; urls: string[] }[] = [
	{
		title: "Resources",
		urls: ["/dashboard/home", "/dashboard/projects", "/dashboard/overview"],
	},
	{
		title: "Operations",
		urls: [
			"/dashboard/monitoring",
			"/dashboard/schedules",
			"/dashboard/sandboxes",
			"/dashboard/requests",
		],
	},
	{
		title: "Infrastructure",
		urls: [
			"/dashboard/docker",
			"/dashboard/traefik",
			"/dashboard/settings/server",
			"/dashboard/settings/servers",
			"/dashboard/settings/deployments",
			"/dashboard/settings/certificates",
			"/dashboard/settings/dns",
		],
	},
	{
		title: "Integrations",
		urls: [
			"/dashboard/settings/git-providers",
			"/dashboard/settings/registry",
			"/dashboard/settings/destinations",
			"/dashboard/settings/notifications",
			"/dashboard/settings/logs-and-metrics",
			"/dashboard/settings/secrets",
			"/dashboard/settings/ai",
		],
	},
	{
		title: "Organization",
		urls: [
			"/dashboard/settings/users",
			"/dashboard/settings/sso",
			"/dashboard/settings/audit-logs",
			"/dashboard/settings/tags",
			"/dashboard/settings/ssh-keys",
			"/dashboard/settings/billing",
		],
	},
	{
		title: "Account",
		urls: ["/dashboard/settings/profile", "/dashboard/settings/sessions"],
	},
];

const flatten = (items: NavItem[]): SingleNavItem[] =>
	items.flatMap((item) => (item.isSingle === false ? item.items : [item]));

export const groupNavItems = (items: NavItem[]): NavGroup[] => {
	const flat = flatten(items);
	const groups = CATEGORIES.map((category) => ({
		title: category.title,
		items: category.urls.flatMap((url) => flat.filter((i) => i.url === url)),
	}));
	const known = new Set(CATEGORIES.flatMap((c) => c.urls));
	const other = flat.filter((item) => !known.has(item.url));
	return [...groups, { title: "Other", items: other }].filter(
		(group) => group.items.length > 0,
	);
};

export const useConsoleMenu = (): {
	home: NavItem[];
	settings: NavItem[];
	help: ExternalLink[];
} => {
	const { data: auth } = api.user.get.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	return createMenuForAuthUser({ auth, permissions, isCloud: !!isCloud });
};
