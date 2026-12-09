import { ShowDomains } from "~/components/dashboard/application/domains/show-domains";

export const DomainsPanel = ({ applicationId }: { applicationId: string }) => (
	<ShowDomains id={applicationId} type="application" />
);
