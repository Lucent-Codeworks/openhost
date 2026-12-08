import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useUiMode } from "~/lib/ui-mode";
import { api } from "~/utils/api";
import { ConsoleShell } from "../console/console-shell";
import { ImpersonationBar } from "../dashboard/impersonation/impersonation-bar";
import { useHubSpotChat } from "../shared/analytics";
import Page from "./side";

const PAGES_WITHOUT_PLAN = [
	"/dashboard/settings/billing",
	"/dashboard/settings/profile",
];

interface Props {
	children: React.ReactNode;
	metaName?: string;
}

export const DashboardLayout = ({ children, metaName }: Props) => {
	const navigate = useNavigate();
	const [uiMode] = useUiMode();
	const pathname = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
	const { data: haveRootAccess } = api.user.haveRootAccess.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: currentPlan } = api.stripe.getCurrentPlan.useQuery(undefined, {
		enabled: isCloud === true,
		refetchOnWindowFocus: false,
		refetchOnMount: false,
		refetchOnReconnect: false,
	});

	const isChatEnabled = isCloud === true && currentPlan === "startup";
	useHubSpotChat(isChatEnabled);

	const { data: onboardingStatus } = api.project.onboardingStatus.useQuery();
	const shouldRedirectToOnboarding =
		pathname !== "/dashboard/home" &&
		!PAGES_WITHOUT_PLAN.includes(pathname) &&
		(onboardingStatus?.shouldShowOnboarding === true ||
			onboardingStatus?.requiresPlan === true);

	useEffect(() => {
		if (shouldRedirectToOnboarding) {
			navigate({ to: "/dashboard/home", replace: true });
		}
	}, [shouldRedirectToOnboarding, navigate]);

	if (shouldRedirectToOnboarding) {
		return null;
	}

	return (
		<>
			{metaName && <title>{metaName} | Dokploy</title>}
			{uiMode === "console" ? (
				<ConsoleShell>{children}</ConsoleShell>
			) : (
				<Page>{children}</Page>
			)}
			{haveRootAccess === true && <ImpersonationBar />}
		</>
	);
};
