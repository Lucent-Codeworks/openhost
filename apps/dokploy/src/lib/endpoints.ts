import type { AppRouter } from "@/server/api/root";
import type { createTRPCContext } from "@/server/api/trpc";

export const DOCUMENT_PROPS_ENDPOINT = "/api/__document-props";

export interface DocumentProps {
	baseUrl: string;
}

declare global {
	// In production the API server and the SSR handler share a process: server/server.ts
	// exposes the API here so SSR calls it directly instead of over loopback HTTP.
	var __DOKPLOY_SSR_API:
		| {
				router: AppRouter;
				createContext: () => ReturnType<typeof createTRPCContext>;
				documentProps: () => Promise<DocumentProps>;
		  }
		| undefined;
}
