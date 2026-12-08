import "~/lib/patch-dom-for-translation";
import {
	createRootRouteWithContext,
	HeadContent,
	Outlet,
	Scripts,
	useRouterState,
} from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { useCloudscapeSetup } from "~/components/console/cloudscape-setup";
import { SearchCommand } from "~/components/dashboard/search-command";
import { Analytics } from "~/components/shared/analytics";
import { ErrorPage } from "~/components/shared/error-page";
import { SensitiveActionDialog } from "~/components/shared/sensitive-action-dialog";
import { Toaster } from "~/components/ui/sonner";
import { TooltipProvider } from "~/components/ui/tooltip";
import { fetchDocumentProps } from "~/lib/api-fetch";
import type { DocumentProps } from "~/lib/endpoints";
import { uiModeScript } from "~/lib/ui-mode";
import type { RouterContext } from "~/router";
import appCss from "../styles.css?url";

const DEFAULT_DESCRIPTION =
	"Deploy and run applications and databases on your own servers.";

const NavigationProgress = () => {
	const loading = useRouterState({ select: (s) => s.status === "pending" });
	if (!loading) return null;
	return (
		<div className="fixed inset-x-0 top-0 z-[9999] h-[3px] animate-pulse bg-primary" />
	);
};

const CloudscapeSetup = () => {
	useCloudscapeSetup();
	return null;
};

const Providers = ({ children }: { children: ReactNode }) => {
	return (
		<TooltipProvider>
			<ThemeProvider
				attribute="class"
				defaultTheme="system"
				enableSystem
				disableTransitionOnChange
			>
				<CloudscapeSetup />
				<NavigationProgress />
				<Analytics />
				<Toaster richColors />
				<SearchCommand />
				<SensitiveActionDialog />
				{children}
			</ThemeProvider>
		</TooltipProvider>
	);
};

const RootDocument = ({ children }: { children: ReactNode }) => (
	<html lang="en" className="font-sans" suppressHydrationWarning>
		<head>
			<script dangerouslySetInnerHTML={{ __html: uiModeScript }} />
			<HeadContent />
		</head>
		<body className="flex h-full w-full flex-col font-sans">
			<Providers>{children}</Providers>
			<Scripts />
		</body>
	</html>
);

const documentHead = (props: DocumentProps | undefined) => {
	const title = "openhost";
	const ogImage = props?.baseUrl ? `${props.baseUrl}/og.png` : "/og.png";

	return {
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ title },
			{ property: "og:title", content: title },
			{ property: "og:description", content: DEFAULT_DESCRIPTION },
			{ property: "og:image", content: ogImage },
		],
		links: [
			{ rel: "stylesheet", href: appCss },
			{ rel: "icon", href: "/icon.svg" },
		],
	};
};

export const Route = createRootRouteWithContext<RouterContext>()({
	validateSearch: (
		search: Record<string, unknown>,
	): { signup?: string; subscription?: string; tier?: string } => ({
		signup: typeof search.signup === "string" ? search.signup : undefined,
		subscription:
			typeof search.subscription === "string" ? search.subscription : undefined,
		tier: search.tier === undefined ? undefined : String(search.tier),
	}),
	loader: async () => {
		try {
			return await fetchDocumentProps();
		} catch {
			return undefined;
		}
	},
	// Like _document.getInitialProps: computed on the initial document request only.
	shouldReload: false,
	head: ({ loaderData }) => documentHead(loaderData),
	shellComponent: RootDocument,
	component: Outlet,
	notFoundComponent: () => <ErrorPage statusCode={404} />,
	errorComponent: () => <ErrorPage statusCode={500} />,
});
