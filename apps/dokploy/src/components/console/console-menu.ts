import type { inferRouterOutputs } from "@trpc/server";
import {
	Activity,
	BarChartHorizontalBigIcon,
	Bell,
	BlocksIcon,
	BotIcon,
	Box,
	Boxes,
	Building2,
	ClipboardList,
	Clock,
	CreditCard,
	Folder,
	Forward,
	GalleryVerticalEnd,
	GitBranch,
	Globe,
	HardDrive,
	House,
	KeyRound,
	LayoutGrid,
	LogIn,
	type LucideIcon,
	Package,
	ScrollText,
	Server,
	ShieldCheck,
	Smartphone,
	Tags,
	User,
	Users,
	Vault,
} from "lucide-react";
import type { AppRouter } from "@/server/api/root";
import { api } from "~/utils/api";

type AuthQueryOutput = inferRouterOutputs<AppRouter>["user"]["get"];
type PermissionsOutput =
	inferRouterOutputs<AppRouter>["user"]["getPermissions"];

export type EnabledOpts = {
	auth?: AuthQueryOutput;
	permissions?: PermissionsOutput;
	isCloud: boolean;
};

export type SingleNavItem = {
	isSingle?: true;
	title: string;
	url: string;
	icon?: LucideIcon;
	isEnabled?: (opts: EnabledOpts) => boolean;
};

export type NavItem =
	| SingleNavItem
	| {
			isSingle: false;
			title: string;
			icon: LucideIcon;
			items: SingleNavItem[];
			isEnabled?: (opts: EnabledOpts) => boolean;
	  };

type Menu = {
	home: NavItem[];
	settings: NavItem[];
};

const MENU: Menu = {
	home: [
		{
			isSingle: true,
			title: "Home",
			url: "/dashboard/home",
			icon: House,
		},
		{
			isSingle: true,
			title: "Projects",
			url: "/dashboard/projects",
			icon: Folder,
		},
		{
			isSingle: true,
			title: "Overview",
			url: "/dashboard/overview",
			icon: LayoutGrid,
			// Only enabled for users with access to services
			isEnabled: ({ permissions }) => !!permissions?.service.read,
		},
		{
			isSingle: true,
			title: "Monitoring",
			url: "/dashboard/monitoring",
			icon: BarChartHorizontalBigIcon,
			// Only enabled in non-cloud environments (product decision) and if user has monitoring.read and docker.read
			isEnabled: ({ isCloud, permissions }) =>
				!isCloud &&
				!!permissions?.monitoring.read &&
				!!permissions?.docker.read,
		},
		{
			isSingle: true,
			title: "Schedules",
			url: "/dashboard/schedules",
			icon: Clock,
			isEnabled: ({ permissions }) => !!permissions?.organization.update,
		},
		{
			isSingle: true,
			title: "Sandboxes",
			url: "/dashboard/sandboxes",
			icon: Box,
			isEnabled: ({ permissions }) => !!permissions?.sandbox.read,
		},
		{
			isSingle: true,
			title: "Traefik File System",
			url: "/dashboard/traefik",
			icon: GalleryVerticalEnd,
			// Only enabled for users with access to Traefik files
			isEnabled: ({ permissions }) => !!permissions?.traefikFiles.read,
		},
		{
			isSingle: true,
			title: "Docker",
			url: "/dashboard/docker",
			icon: BlocksIcon,
			// Only enabled for users with access to Docker
			isEnabled: ({ permissions }) => !!permissions?.docker.read,
		},
		{
			isSingle: true,
			title: "Requests",
			url: "/dashboard/requests",
			icon: Forward,
			// Only enabled for users with access to Docker in non-cloud environments
			isEnabled: ({ permissions, isCloud }) =>
				!!(permissions?.docker.read && !isCloud),
		},
	],

	settings: [
		{
			isSingle: true,
			title: "Web Server",
			url: "/dashboard/settings/server",
			icon: Activity,
			// Only enabled for admins in non-cloud environments
			isEnabled: ({ permissions, isCloud }) =>
				!!(permissions?.organization.update && !isCloud),
		},
		{
			isSingle: true,
			title: "Profile",
			url: "/dashboard/settings/profile",
			icon: User,
		},
		{
			isSingle: true,
			title: "Sessions",
			icon: Smartphone,
			url: "/dashboard/settings/sessions",
		},
		{
			isSingle: true,
			title: "Remote Servers",
			url: "/dashboard/settings/servers",
			icon: Server,
			isEnabled: ({ permissions }) => !!permissions?.server.read,
		},
		{
			isSingle: true,
			title: "Deployments",
			url: "/dashboard/settings/deployments",
			icon: Boxes,
			isEnabled: ({ permissions, isCloud }) =>
				!!(permissions?.server.read && !isCloud),
		},
		{
			isSingle: true,
			title: "Organizations",
			url: "/dashboard/settings/organizations",
			icon: Building2,
		},
		{
			isSingle: true,
			title: "Users",
			icon: Users,
			url: "/dashboard/settings/users",
			// Only enabled for users with member.read permission
			isEnabled: ({ permissions }) => !!permissions?.member.read,
		},
		{
			isSingle: true,
			title: "Audit Logs",
			icon: ClipboardList,
			url: "/dashboard/settings/audit-logs",
			isEnabled: ({ permissions }) => !!permissions?.auditLog.read,
		},
		{
			isSingle: true,
			title: "SSH Keys",
			icon: KeyRound,
			url: "/dashboard/settings/ssh-keys",
			// Only enabled for users with access to SSH keys
			isEnabled: ({ permissions }) => !!permissions?.sshKeys.read,
		},
		{
			title: "AI",
			icon: BotIcon,
			url: "/dashboard/settings/ai",
			isSingle: true,
			isEnabled: ({ permissions }) =>
				!!(
					permissions?.ai.read ||
					permissions?.ai.create ||
					permissions?.ai.update ||
					permissions?.ai.delete
				),
		},
		{
			isSingle: true,
			title: "Tags",
			url: "/dashboard/settings/tags",
			icon: Tags,
			isEnabled: ({ permissions }) => !!permissions?.tag.read,
		},
		{
			isSingle: true,
			title: "Git",
			url: "/dashboard/settings/git-providers",
			icon: GitBranch,
			// Only enabled for users with access to Git providers
			isEnabled: ({ permissions }) => !!permissions?.gitProviders.read,
		},
		{
			isSingle: true,
			title: "Registry",
			url: "/dashboard/settings/registry",
			icon: Package,
			isEnabled: ({ permissions }) => !!permissions?.registry.read,
		},
		{
			isSingle: true,
			title: "Logs & Metrics",
			url: "/dashboard/settings/logs-and-metrics",
			icon: ScrollText,
			isEnabled: ({ permissions }) => !!permissions?.telemetryProvider.read,
		},
		{
			isSingle: true,
			title: "Secrets",
			url: "/dashboard/settings/secrets",
			icon: Vault,
			isEnabled: ({ permissions }) => !!permissions?.vaultProvider.create,
		},
		{
			isSingle: true,
			title: "DNS Providers",
			url: "/dashboard/settings/dns",
			icon: Globe,
			isEnabled: ({ permissions }) => !!permissions?.dnsProvider.read,
		},
		{
			isSingle: true,
			title: "S3 Destinations",
			url: "/dashboard/settings/destinations",
			icon: HardDrive,
			isEnabled: ({ permissions }) => !!permissions?.destination.read,
		},

		{
			isSingle: true,
			title: "Certificates",
			url: "/dashboard/settings/certificates",
			icon: ShieldCheck,
			isEnabled: ({ permissions }) => !!permissions?.certificate.read,
		},
		{
			isSingle: true,
			title: "Notifications",
			url: "/dashboard/settings/notifications",
			icon: Bell,
			// Only enabled for users with access to notifications
			isEnabled: ({ permissions }) => !!permissions?.notification.read,
		},
		{
			isSingle: true,
			title: "Billing",
			url: "/dashboard/settings/billing",
			icon: CreditCard,
			// Only enabled for owners in cloud environments
			isEnabled: ({ auth, isCloud }) => !!(auth?.role === "owner" && isCloud),
		},
		{
			isSingle: true,
			title: "SSO",
			url: "/dashboard/settings/sso",
			icon: LogIn,
			isEnabled: ({ permissions }) => !!permissions?.organization.update,
		},
	],
} as const;
/**
 * Creates a menu based on the current user's role and permissions
 * @returns a menu object with the home and settings items
 */
export function createMenuForAuthUser(opts: {
	auth?: AuthQueryOutput;
	permissions?: PermissionsOutput;
	isCloud: boolean;
}): Menu {
	const filterEnabled = <
		T extends {
			isEnabled?: (o: EnabledOpts) => boolean;
		},
	>(
		items: readonly T[],
	): T[] =>
		items.filter((item) =>
			!item.isEnabled
				? true
				: item.isEnabled({
						auth: opts.auth,
						permissions: opts.permissions,
						isCloud: opts.isCloud,
					}),
		) as T[];

	return {
		home: filterEnabled(MENU.home),
		settings: filterEnabled(MENU.settings),
	};
}

/**
 * Determines if an item url is active based on the current pathname
 * @returns true if the item url is active, false otherwise
 */
export function isActiveRoute(opts: {
	/** The url of the item. Usually obtained from `item.url` */
	itemUrl: string;
	/** The current pathname. Usually obtained from the router state */
	pathname: string;
}): boolean {
	const normalizedItemUrl = opts.itemUrl?.replace("/projects", "/project");
	const normalizedPathname = opts.pathname?.replace("/projects", "/project");

	if (!normalizedPathname) return false;

	if (normalizedPathname === normalizedItemUrl) return true;

	if (normalizedPathname.startsWith(normalizedItemUrl)) {
		const nextChar = normalizedPathname.charAt(normalizedItemUrl.length);
		return nextChar === "/";
	}

	return false;
}

/**
 * Finds the active nav item based on the current pathname
 * @returns the active nav item with `SingleNavItem` type or undefined if none is active
 */
export function findActiveNavItem(
	navItems: NavItem[],
	pathname: string,
): SingleNavItem | undefined {
	const found = navItems.find((item) =>
		item.isSingle !== false
			? // The current item is single, so check if the item url is active
				isActiveRoute({ itemUrl: item.url, pathname })
			: // The current item is not single, so check if any of the sub items are active
				item.items.some((item) =>
					isActiveRoute({ itemUrl: item.url, pathname }),
				),
	);

	if (found?.isSingle !== false) {
		// The found item is single, so return it
		return found;
	}

	// The found item is not single, so find the active sub item
	return found?.items.find((item) =>
		isActiveRoute({ itemUrl: item.url, pathname }),
	);
}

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
			"/dashboard/settings/organizations",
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

export const useConsoleMenu = (): Menu => {
	const { data: auth } = api.user.get.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	return createMenuForAuthUser({ auth, permissions, isCloud: !!isCloud });
};
