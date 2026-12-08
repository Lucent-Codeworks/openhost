import { Link } from "@tanstack/react-router";
import { ChevronDown, CircleHelp, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { openSearchCommand } from "~/components/dashboard/search-command";
import { Logo } from "~/components/shared/logo";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";
import {
	InvitationsBell,
	OrganizationSwitcher,
} from "../layouts/organization-switcher";
import { UserNav } from "../layouts/user-nav";
import { useConsoleMenu } from "./console-menu";
import { ServicesMenu } from "./services-menu";
import { topBarButton, topBarIconButton } from "./top-bar-styles";

const useShortcutLabel = () => {
	const [label, setLabel] = useState("Ctrl J");
	useEffect(() => {
		if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setLabel("⌘J");
	}, []);
	return label;
};

export const TopBar = () => {
	const { data: activeOrganization } = api.organization.active.useQuery();
	const { help } = useConsoleMenu();
	const shortcut = useShortcutLabel();

	return (
		<header className="fixed inset-x-0 top-0 z-30 flex h-10 items-center gap-1 bg-topbar px-2 text-topbar-foreground sm:gap-2 sm:px-3">
			<a
				href="#main-content"
				className="sr-only rounded-md bg-background px-3 py-1.5 text-sm text-foreground focus:not-sr-only focus:absolute focus:left-2 focus:top-1.5 focus:z-50"
			>
				Skip to content
			</a>
			<SidebarTrigger className={cn(topBarIconButton, "md:hidden")} />
			<Link
				to="/dashboard/home"
				className="flex shrink-0 items-center gap-2 rounded-md px-1.5 py-1 hover:bg-white/10"
			>
				<Logo className="size-5" />
				<span className="hidden font-bold tracking-tight sm:inline">
					openhost
				</span>
			</Link>
			<span
				className="hidden rounded-sm border border-white/25 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-topbar-foreground/80 lg:inline"
				title="You can switch back to the classic UI from the account menu"
			>
				Preview
			</span>
			<ServicesMenu />

			<button
				type="button"
				onClick={openSearchCommand}
				className="mx-1 flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md border border-white/20 bg-white/10 px-2 text-left text-sm text-topbar-foreground/70 outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-ring sm:mx-2 sm:max-w-md"
			>
				<Search className="size-4 shrink-0" />
				<span className="hidden truncate sm:inline">
					Search projects and services
				</span>
				<kbd className="ml-auto hidden rounded border border-white/25 px-1 font-sans text-[11px] sm:inline">
					{shortcut}
				</kbd>
			</button>

			<div className="ml-auto flex items-center gap-0.5 sm:gap-1">
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							variant="ghost"
							size="icon"
							className={topBarIconButton}
							aria-label="Help"
						>
							<CircleHelp className="size-4" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-48">
						<DropdownMenuLabel>Help</DropdownMenuLabel>
						{help.map((item) => (
							<DropdownMenuItem key={item.name} asChild>
								<a href={item.url} target="_blank" rel="noopener noreferrer">
									<item.icon className="size-4" />
									{item.name}
								</a>
							</DropdownMenuItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>

				<InvitationsBell
					side="bottom"
					align="end"
					buttonClassName={topBarIconButton}
				/>

				<OrganizationSwitcher side="bottom" align="end">
					<button
						type="button"
						className={cn(topBarButton, "max-w-48")}
						aria-label="Switch organization"
					>
						<span className="hidden truncate md:inline">
							{activeOrganization?.name ?? "Organization"}
						</span>
						<span className="md:hidden">Org</span>
						<ChevronDown className="size-3.5 shrink-0 opacity-70" />
					</button>
				</OrganizationSwitcher>

				<UserNav variant="topbar" />
			</div>
		</header>
	);
};
