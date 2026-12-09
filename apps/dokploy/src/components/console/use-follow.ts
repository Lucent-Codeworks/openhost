import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";

type FollowEvent = CustomEvent<{ href?: string; external?: boolean }>;

/**
 * Cloudscape links render real anchors and fire `onFollow` on plain clicks
 * only, so modified clicks still open a new tab; this routes the plain ones
 * through the router instead of a full page load.
 */
export const useFollow = () => {
	const router = useRouter();
	return useCallback(
		(event: FollowEvent) => {
			const { href, external } = event.detail;
			if (!href || external || /^https?:/.test(href)) return;
			event.preventDefault();
			void router.navigate({ href });
		},
		[router],
	);
};
