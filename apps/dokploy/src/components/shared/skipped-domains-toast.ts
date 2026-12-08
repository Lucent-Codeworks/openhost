import { notify } from "~/components/console/notify";

export const warnSkippedDomains = (skippedDomains: string[]) => {
	if (skippedDomains.length === 0) return;
	notify("warning", {
		header: "Some template domains were not created",
		content:
			"Your role does not allow them. Add a domain from the allowed list in the Domains tab.",
	});
};
