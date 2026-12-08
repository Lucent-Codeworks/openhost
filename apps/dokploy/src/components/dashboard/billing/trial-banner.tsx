import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import { useNavigate } from "@tanstack/react-router";

import { api } from "~/utils/api";

export const TrialBanner = () => {
	const navigate = useNavigate();
	const { data: billingStatus } = api.stripe.getBillingStatus.useQuery();
	const { mutateAsync: createCustomerPortalSession, isPending } =
		api.stripe.createCustomerPortalSession.useMutation();

	const handleAddPaymentMethod = async () => {
		const session = await createCustomerPortalSession().catch(() => null);
		if (session?.url) {
			window.open(session.url);
			return;
		}
		navigate({ to: "/dashboard/settings/billing" });
	};

	if (!billingStatus?.isOnTrial || billingStatus.hasPaymentMethod) {
		return null;
	}

	const daysRemaining = billingStatus.trialDaysRemaining ?? 0;
	const daysLabel = `${daysRemaining} day${daysRemaining === 1 ? "" : "s"}`;

	return (
		<Alert
			type="warning"
			action={
				<Button loading={isPending} onClick={handleAddPaymentMethod}>
					Add payment method
				</Button>
			}
		>
			{daysRemaining > 0
				? `You have ${daysLabel} left in your free trial. Add a payment method to keep your servers.`
				: "Your free trial ends today. Add a payment method to keep your servers."}
		</Alert>
	);
};
