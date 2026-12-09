import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { loadStripe } from "@stripe/stripe-js";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { StatusIndicator } from "~/components/console/status-indicator";
import {
	calculatePriceHobby,
	calculatePriceStartup,
	STARTUP_SERVERS_INCLUDED,
} from "~/components/dashboard/settings/billing/show-billing";
import { resetPostHog } from "~/components/shared/analytics";
import { authClient } from "~/lib/auth-client";
import { api } from "~/utils/api";
import { OtherOrganizations } from "./other-organizations";
import { ScreenHeading } from "./screen-heading";
import { trackOnboarding } from "./track";

const stripePromise = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
	? loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)
	: null;

type Tier = "hobby" | "startup";

const CONNECT_PLANS: {
	tier: Tier;
	name: string;
	description: string;
	features: string[];
	recommended?: boolean;
}[] = [
	{
		tier: "hobby",
		name: "Hobby",
		description: "For individual developers",
		features: [
			"Setup 1 server",
			"Unlimited apps & databases",
			"2 environments",
			"Community support",
		],
	},
	{
		tier: "startup",
		name: "Startup",
		description: "For small to mid-size teams",
		recommended: true,
		features: [
			`Setup up to ${STARTUP_SERVERS_INCLUDED} servers`,
			"Unlimited users & environments",
			"Basic RBAC + 2FA",
			"Email & chat support",
		],
	},
];

export const PlanScreen = () => {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { data: status } = api.project.onboardingStatus.useQuery();
	const canManageBilling = status?.canManageBilling === true;

	const [isAnnual, setIsAnnual] = useState(false);
	const [loading, setLoading] = useState<string | null>(null);

	const { data: products } = api.stripe.getProducts.useQuery(undefined, {
		enabled: canManageBilling,
	});
	const { mutateAsync: createCheckoutSession } =
		api.stripe.createCheckoutSession.useMutation();
	const handleConnectCheckout = async (tier: Tier) => {
		const productId =
			tier === "hobby" ? products?.hobbyProductId : products?.startupProductId;
		if (!productId) return;
		trackOnboarding("plan_chosen", {
			plan: tier,
			source: "onboarding",
			interval: isAnnual ? "year" : "month",
		});
		setLoading(tier);
		try {
			const stripe = await stripePromise;
			const session = await createCheckoutSession({
				tier,
				productId,
				serverQuantity: tier === "startup" ? STARTUP_SERVERS_INCLUDED : 1,
				isAnnual,
				fromOnboarding: true,
			});
			await stripe?.redirectToCheckout({ sessionId: session.sessionId });
		} catch {
			notify("error", { header: "Couldn't start checkout" });
			setLoading(null);
		}
	};

	const signOut = async () => {
		await authClient.signOut();
		resetPostHog();
		queryClient.clear();
		await navigate({ to: "/" });
	};

	const signOutLink = (
		<Box>
			<Button variant="link" onClick={signOut}>
				Sign out
			</Button>
		</Box>
	);

	if (status && !canManageBilling) {
		return (
			<SpaceBetween size="xl">
				<ScreenHeading eyebrow="Billing" title="This organization has no plan.">
					Ask the owner or an admin to choose a plan in Settings, Billing.
				</ScreenHeading>
				<OtherOrganizations />
				{signOutLink}
			</SpaceBetween>
		);
	}

	return (
		<SpaceBetween size="xl">
			<ScreenHeading eyebrow="Get started" title="Choose a plan" />
			<Container
				header={
					<Header
						variant="h2"
						actions={
							<SegmentedControl
								label="Billing interval"
								selectedId={isAnnual ? "year" : "month"}
								onChange={({ detail }) =>
									setIsAnnual(detail.selectedId === "year")
								}
								options={[
									{ id: "month", text: "Monthly" },
									{ id: "year", text: "Yearly (20% off)" },
								]}
							/>
						}
					>
						Plan
					</Header>
				}
			>
				<ColumnLayout columns={2}>
					{CONNECT_PLANS.map((plan) => {
						const price =
							plan.tier === "hobby"
								? calculatePriceHobby(1, isAnnual)
								: calculatePriceStartup(STARTUP_SERVERS_INCLUDED, isAnnual);
						const productId =
							plan.tier === "hobby"
								? products?.hobbyProductId
								: products?.startupProductId;
						return (
							<Container
								key={plan.tier}
								fitHeight
								header={
									<Header
										variant="h3"
										description={plan.description}
										info={
											plan.recommended ? (
												<Badge color="green">Recommended</Badge>
											) : undefined
										}
									>
										{plan.name}
									</Header>
								}
								footer={
									<Button
										variant={plan.recommended ? "primary" : "normal"}
										fullWidth
										loading={loading === plan.tier}
										disabled={
											(loading !== null && loading !== plan.tier) || !productId
										}
										onClick={() => handleConnectCheckout(plan.tier)}
									>
										Subscribe
									</Button>
								}
							>
								<SpaceBetween size="s">
									<Box variant="h1" tagOverride="p">
										${price.toFixed(2)}
										<Box variant="span" color="text-body-secondary">
											{isAnnual ? " /yr" : " /mo"}
										</Box>
									</Box>
									<SpaceBetween size="xxs">
										{plan.features.map((feature) => (
											<StatusIndicator key={feature} type="success">
												{feature}
											</StatusIndicator>
										))}
									</SpaceBetween>
								</SpaceBetween>
							</Container>
						);
					})}
				</ColumnLayout>
			</Container>
			<OtherOrganizations />
			{signOutLink}
		</SpaceBetween>
	);
};
