import type { ReactNode } from "react";
import { setUiMode } from "~/lib/ui-mode";
import Page from "../layouts/side";

// Until the console shell lands this reuses the classic layout, so the toggle
// can ship first and screens can be migrated behind it one at a time.
export const ConsoleShell = ({ children }: { children: ReactNode }) => (
	<>
		<Page>{children}</Page>
		<div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-foreground px-4 py-2 text-xs text-background shadow-lg">
			<span>You're previewing the new console.</span>
			<button
				type="button"
				className="font-medium underline underline-offset-2"
				onClick={() => setUiMode("classic")}
			>
				Switch back to classic
			</button>
		</div>
	</>
);
