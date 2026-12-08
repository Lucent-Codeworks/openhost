import { Link, useRouterState } from "@tanstack/react-router";
import {
	type CSSProperties,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
} from "~/components/ui/breadcrumb";
import { Separator } from "~/components/ui/separator";
import {
	SIDEBAR_COOKIE_NAME,
	SidebarInset,
	SidebarProvider,
	SidebarTrigger,
} from "~/components/ui/sidebar";
import { TimeBadge } from "~/components/ui/time-badge";
import { SurfaceContext } from "~/lib/surface";
import { api } from "~/utils/api";
import { NoServerBanner } from "../dashboard/billing/no-server-banner";
import { TrialBanner } from "../dashboard/billing/trial-banner";
import { findActiveNavItem } from "../layouts/side";
import { useConsoleMenu } from "./console-menu";
import { ConsoleNav } from "./console-nav";
import { clearFlashesOnNavigate, Flashbar } from "./flashbar";
import { TopBar } from "./top-bar";

const readSidebarCookie = () => {
	const value = document.cookie
		.split("; ")
		.find((row) => row.startsWith(`${SIDEBAR_COOKIE_NAME}=`))
		?.split("=")[1];
	return value === undefined ? true : value === "true";
};

export const ConsoleShell = ({ children }: { children: ReactNode }) => {
	// The shell only mounts on the client (the UI mode is read from the DOM),
	// so the cookie can be read up front instead of after a first paint.
	const [open, setOpen] = useState(readSidebarCookie);

	const pathname = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { home, settings } = useConsoleMenu();
	const activeItem = findActiveNavItem([...home, ...settings], pathname);
	// Project pages render their own breadcrumb header, as in the classic shell.
	const showHeader = !pathname.includes("/dashboard/project");

	const previousPathname = useRef(pathname);
	useEffect(() => {
		if (previousPathname.current === pathname) return;
		previousPathname.current = pathname;
		clearFlashesOnNavigate();
	}, [pathname]);

	return (
		<SurfaceContext.Provider value="console">
			<SidebarProvider
				open={open}
				onOpenChange={(next) => {
					setOpen(next);
					// biome-ignore lint/suspicious/noDocumentCookie: shared with the classic sidebar so both shells remember the same state.
					document.cookie = `${SIDEBAR_COOKIE_NAME}=${next}; path=/`;
				}}
				className="pt-10"
				style={
					{
						"--sidebar-width": "15rem",
						"--sidebar-width-mobile": "17rem",
					} as CSSProperties
				}
			>
				<TopBar />
				<ConsoleNav />
				<SidebarInset className="min-h-[calc(100svh-(--spacing(10)))]">
					{isCloud === true && <TrialBanner />}
					{isCloud === true && <NoServerBanner />}
					{showHeader && (
						<header className="flex h-12 shrink-0 items-center justify-between gap-2 px-4">
							<div className="flex items-center gap-2">
								<SidebarTrigger className="-ml-1" />
								<Separator orientation="vertical" className="mr-2 h-4" />
								<Breadcrumb>
									<BreadcrumbList>
										<BreadcrumbItem>
											<BreadcrumbLink asChild>
												<Link to={activeItem?.url || "/"}>
													{activeItem?.title}
												</Link>
											</BreadcrumbLink>
										</BreadcrumbItem>
									</BreadcrumbList>
								</Breadcrumb>
							</div>
							{!isCloud && <TimeBadge />}
						</header>
					)}
					<div
						id="main-content"
						tabIndex={-1}
						className="flex w-full flex-col p-2 pt-0 outline-none sm:p-4 sm:pt-0"
					>
						<Flashbar />
						{children}
					</div>
				</SidebarInset>
			</SidebarProvider>
		</SurfaceContext.Provider>
	);
};
