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
import { isActiveRoute } from "../layouts/side";
import { UpdateServerButton } from "../layouts/update-server";
import { groupNavItems, useConsoleMenu } from "./console-menu";

const NavLink = ({
	url,
	title,
	pathname,
}: {
	url: string;
	title: string;
	pathname: string;
}) => (
	<SidebarMenuItem>
		<SidebarMenuButton
			asChild
			size="sm"
			isActive={isActiveRoute({ itemUrl: url, pathname })}
			className="data-active:font-semibold"
		>
			<Link to={url}>{title}</Link>
		</SidebarMenuButton>
	</SidebarMenuItem>
);

export const ConsoleNav = () => {
	const pathname = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
	const { home, settings } = useConsoleMenu();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: version } = api.settings.getDokployVersion.useQuery();

	const inSettings = pathname.startsWith("/dashboard/settings");
	const groups = groupNavItems(inSettings ? settings : home);
	const firstSettingsUrl = groupNavItems(settings)[0]?.items[0]?.url;

	return (
		<Sidebar
			collapsible="offcanvas"
			className="top-10! h-[calc(100svh-(--spacing(10)))]!"
		>
			<SidebarContent className="gap-0 py-2">
				{inSettings && (
					<SidebarGroup className="py-1">
						<SidebarMenu>
							<SidebarMenuItem>
								<SidebarMenuButton asChild size="sm">
									<Link to="/dashboard/home">
										<ArrowLeft />
										Back to resources
									</Link>
								</SidebarMenuButton>
							</SidebarMenuItem>
						</SidebarMenu>
					</SidebarGroup>
				)}
				{groups.map((group) => (
					<SidebarGroup key={group.title} className="py-1">
						<SidebarGroupLabel className="h-7 text-[11px] font-bold uppercase tracking-wide">
							{group.title}
						</SidebarGroupLabel>
						<SidebarMenu>
							{group.items.map((item) => (
								<NavLink
									key={item.url}
									url={item.url}
									title={item.title}
									pathname={pathname}
								/>
							))}
						</SidebarMenu>
					</SidebarGroup>
				))}
				{!inSettings && firstSettingsUrl && (
					<SidebarGroup className="mt-auto py-1">
						<SidebarMenu>
							<SidebarMenuItem>
								<SidebarMenuButton asChild size="sm">
									<Link to={firstSettingsUrl}>
										<Settings />
										Settings
									</Link>
								</SidebarMenuButton>
							</SidebarMenuItem>
						</SidebarMenu>
					</SidebarGroup>
				)}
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
