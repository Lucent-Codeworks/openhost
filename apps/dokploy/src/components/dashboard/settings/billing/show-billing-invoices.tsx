import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { BillingTabs } from "./show-billing";
import { ShowInvoices } from "./show-invoices";

export const ShowBillingInvoices = () => (
	<SpaceBetween size="l">
		<Header variant="h1" description="Manage your subscription and invoices.">
			Billing
		</Header>
		<BillingTabs>
			<ShowInvoices />
		</BillingTabs>
	</SpaceBetween>
);
