import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowLeft, Settings } from "lucide-react";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupLabel,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
} from "~/components/ui/sidebar";
import { api } from "~/utils/api";
import { isActiveRoute, type SingleNavItem } from "../layouts/side";
import { UpdateServerButton } from "../layouts/update-server";
import { groupNavItems, useConsoleMenu } from "./console-menu";
import { useFavorites } from "./favorites";
import { ProjectNav } from "./project-nav";

const groupLabel = "h-7 text-[11px] font-bold uppercase tracking-wide";

const NavLinks = ({
	title,
	items,
	pathname,
}: {
	title: string;
	items: SingleNavItem[];
	pathname: string;
}) => (
	<SidebarGroup className="py-1">
		<SidebarGroupLabel className={groupLabel}>{title}</SidebarGroupLabel>
		<SidebarMenu>
			{items.map((item) => (
				<SidebarMenuItem key={item.url}>
					<SidebarMenuButton
						asChild
						size="sm"
						isActive={isActiveRoute({ itemUrl: item.url, pathname })}
						className="data-active:font-semibold"
					>
						<Link to={item.url}>{item.title}</Link>
					</SidebarMenuButton>
				</SidebarMenuItem>
			))}
		</SidebarMenu>
	</SidebarGroup>
);

const BackLink = ({ to, label }: { to: string; label: string }) => (
	<SidebarGroup className="py-1">
		<SidebarMenu>
			<SidebarMenuItem>
				<SidebarMenuButton asChild size="sm">
					<Link to={to}>
						<ArrowLeft />
						{label}
					</Link>
				</SidebarMenuButton>
			</SidebarMenuItem>
		</SidebarMenu>
	</SidebarGroup>
);

export const ConsoleNav = () => {
	const pathname = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
	const { home, settings } = useConsoleMenu();
	const { favorites } = useFavorites();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: version } = api.settings.getDokployVersion.useQuery();

	const inSettings = pathname.startsWith("/dashboard/settings");
	const inProject = pathname.startsWith("/dashboard/project/");
	const allItems = groupNavItems([...home, ...settings]).flatMap(
		(g) => g.items,
	);
	const favoriteItems = favorites
		.map((url) => allItems.find((item) => item.url === url))
		.filter((item): item is SingleNavItem => !!item);

	return (
		<Sidebar
			collapsible="offcanvas"
			className="top-10! h-[calc(100svh-(--spacing(10)))]!"
		>
			<SidebarContent className="gap-0 py-2">
				<nav aria-label="Console" className="flex flex-1 flex-col">
					{inProject ? (
						<ProjectNav />
					) : (
						<>
							{inSettings && (
								<BackLink to="/dashboard/home" label="Back to resources" />
							)}
							{!inSettings && favoriteItems.length > 0 && (
								<NavLinks
									title="Favorites"
									items={favoriteItems}
									pathname={pathname}
								/>
							)}
							{groupNavItems(inSettings ? settings : home).map((group) => (
								<NavLinks
									key={group.title}
									title={group.title}
									items={group.items}
									pathname={pathname}
								/>
							))}
						</>
					)}
					{!inSettings && (
						<SidebarGroup className="mt-auto py-1">
							<SidebarMenu>
								<SidebarMenuItem>
									<SidebarMenuButton asChild size="sm">
										<Link to="/dashboard/settings/profile">
											<Settings />
											Settings
										</Link>
									</SidebarMenuButton>
								</SidebarMenuItem>
							</SidebarMenu>
						</SidebarGroup>
					)}
				</nav>
			</SidebarContent>
			<SidebarFooter className="gap-2">
				{!isCloud && permissions?.organization.update && <UpdateServerButton />}
				{version && (
					<div className="px-2 text-xs text-muted-foreground">
						Version {version}
					</div>
				)}
			</SidebarFooter>
		</Sidebar>
	);
};
