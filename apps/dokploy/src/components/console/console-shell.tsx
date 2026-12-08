import AppLayout from "@cloudscape-design/components/app-layout";
import BreadcrumbGroup, {
	type BreadcrumbGroupProps,
} from "@cloudscape-design/components/breadcrumb-group";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useParams, useRouterState } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { SurfaceContext } from "~/lib/surface";
import { api } from "~/utils/api";
import { NoServerBanner } from "../dashboard/billing/no-server-banner";
import { TrialBanner } from "../dashboard/billing/trial-banner";
import { findActiveNavItem } from "../layouts/side";
import {
	extractServicesFromEnvironment,
	SERVICE_QUERY_KEYS,
} from "../shared/advance-breadcrumb";
import { useCloudscapeSetup } from "./cloudscape-setup";
import { useConsoleMenu } from "./console-menu";
import { ConsoleNav } from "./console-nav";
import { clearFlashesOnNavigate, Flashbar } from "./flashbar";
import { serviceHref } from "./service-link";
import { TopBar } from "./top-bar";
import { useFollow } from "./use-follow";

const NAV_COOKIE = "openhost-console-nav";

const readNavCookie = () =>
	!document.cookie.split("; ").includes(`${NAV_COOKIE}=closed`);

const HOME = { text: "openhost", href: "/dashboard/home" };

const useBreadcrumbs = (pathname: string): BreadcrumbGroupProps.Item[] => {
	const params = useParams({ strict: false });
	const { home, settings } = useConsoleMenu();
	const projectId = params.projectId ?? "";
	const environmentId = params.environmentId ?? "";
	const serviceId = SERVICE_QUERY_KEYS.map((key) => params[key]).find(Boolean);
	const { data: project } = api.project.one.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);
	const { data: environment } = api.environment.one.useQuery(
		{ environmentId },
		{ enabled: !!environmentId },
	);

	if (!projectId) {
		const active = findActiveNavItem([...home, ...settings], pathname);
		return active ? [HOME, { text: active.title, href: active.url }] : [HOME];
	}

	const projectHref = `/dashboard/project/${projectId}`;
	const environmentHref = `${projectHref}/environment/${environmentId}`;
	const service = extractServicesFromEnvironment(environment).find(
		(s) => s.id === serviceId,
	);
	return [
		HOME,
		{ text: "Projects", href: "/dashboard/projects" },
		{ text: project?.name ?? "Project", href: environmentHref },
		...(environment ? [{ text: environment.name, href: environmentHref }] : []),
		...(service
			? [
					{
						text: service.name,
						href: serviceHref(projectId, environmentId, service),
					},
				]
			: []),
		...(pathname.endsWith("/create/application")
			? [{ text: "Create application", href: pathname }]
			: []),
	];
};

export const ConsoleShell = ({ children }: { children: ReactNode }) => {
	useCloudscapeSetup();
	const follow = useFollow();
	// The shell only mounts on the client (the UI mode is read from the DOM),
	// so the cookie can be read up front instead of after a first paint.
	const [navigationOpen, setNavigationOpen] = useState(readNavCookie);

	const pathname = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const breadcrumbs = useBreadcrumbs(pathname);

	const previousPathname = useRef(pathname);
	useEffect(() => {
		if (previousPathname.current === pathname) return;
		previousPathname.current = pathname;
		clearFlashesOnNavigate();
	}, [pathname]);

	return (
		<SurfaceContext.Provider value="console">
			<div id="console-top-nav" className="sticky top-0 z-1002">
				<TopBar />
			</div>
			<AppLayout
				headerSelector="#console-top-nav"
				navigation={<ConsoleNav />}
				navigationOpen={navigationOpen}
				onNavigationChange={({ detail }) => {
					setNavigationOpen(detail.open);
					// biome-ignore lint/suspicious/noDocumentCookie: a per-browser layout preference, read before first paint.
					document.cookie = `${NAV_COOKIE}=${detail.open ? "open" : "closed"}; path=/; max-age=31536000; samesite=lax`;
				}}
				breadcrumbs={
					<BreadcrumbGroup
						items={breadcrumbs}
						onFollow={follow}
						ariaLabel="Breadcrumbs"
					/>
				}
				notifications={
					<SpaceBetween size="xs">
						{isCloud === true && <TrialBanner />}
						{isCloud === true && <NoServerBanner />}
						<Flashbar />
					</SpaceBetween>
				}
				toolsHide
				maxContentWidth={Number.MAX_VALUE}
				ariaLabels={{
					navigation: "Side navigation",
					navigationClose: "Close side navigation",
					navigationToggle: "Open side navigation",
					notifications: "Notifications",
				}}
				content={
					<div id="main-content" tabIndex={-1} className="outline-none">
						{children}
					</div>
				}
			/>
		</SurfaceContext.Provider>
	);
};
