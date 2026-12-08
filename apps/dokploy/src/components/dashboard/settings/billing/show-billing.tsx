import Alert from "@cloudscape-design/components/alert";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Icon from "@cloudscape-design/components/icon";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import Tabs from "@cloudscape-design/components/tabs";
import Tiles from "@cloudscape-design/components/tiles";
import Toggle from "@cloudscape-design/components/toggle";
import { loadStripe } from "@stripe/stripe-js";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

const stripePromise = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
	? loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)
	: null;

/** Precio legacy / Hobby: $4.50/mo primer servidor, $3.50 siguientes; anual $45.90 primero, $35.70 siguientes. */
export const calculatePrice = (count: number, isAnnual = false) => {
	if (isAnnual) {
		if (count <= 1) return 45.9;
		return 35.7 * count;
	}
	if (count <= 1) return 4.5;
	return count * 3.5;
};

/** Hobby: $4.50/mo per server; annual 20% off = $43.20/yr per server (4.5 * 12 * 0.8). */
export const calculatePriceHobby = (count: number, isAnnual = false) => {
	const perServerMonthly = 4.5;
	const perServerAnnual = 43.2; // 4.5 * 12 * 0.8
	return isAnnual ? count * perServerAnnual : count * perServerMonthly;
};

/** Startup: 3 servers included ($15/mo); extra servers $4.50/mo each. Annual 20% off. */
export const STARTUP_SERVERS_INCLUDED = 3;
export const calculatePriceStartup = (count: number, isAnnual = false) => {
	const baseMonthly = 15;
	const extraMonthly = 4.5;
	const baseAnnual = 144; // 15 * 12 * 0.8
	const extraAnnual = 43.2; // 4.5 * 12 * 0.8, consistent with Hobby annual
	if (count <= STARTUP_SERVERS_INCLUDED)
		return isAnnual ? baseAnnual : baseMonthly;
	return isAnnual
		? baseAnnual + (count - STARTUP_SERVERS_INCLUDED) * extraAnnual
		: baseMonthly + (count - STARTUP_SERVERS_INCLUDED) * extraMonthly;
};

const BILLING_TABS = [
	{
		id: "subscription",
		label: "Subscription",
		href: "/dashboard/settings/billing",
	},
	{ id: "invoices", label: "Invoices", href: "/dashboard/settings/invoices" },
] as const;

/** Subscription and Invoices are separate routes shown as tabs of one page. */
export const BillingTabs = ({ children }: { children: ReactNode }) => {
	const { pathname } = useLocation();
	const navigate = useNavigate();
	const active =
		BILLING_TABS.find((tab) => tab.href === pathname) ?? BILLING_TABS[0];
	return (
		<Tabs
			activeTabId={active.id}
			onChange={({ detail }) => {
				const tab = BILLING_TABS.find((t) => t.id === detail.activeTabId);
				if (tab) void navigate({ to: tab.href });
			}}
			tabs={BILLING_TABS.map((tab) => ({
				id: tab.id,
				label: tab.label,
				content: tab.id === active.id ? children : null,
			}))}
		/>
	);
};

const ServerStepper = ({
	value,
	min,
	onChange,
}: {
	value: number;
	min: number;
	onChange: (value: number) => void;
}) => (
	<SpaceBetween direction="horizontal" size="xs" alignItems="center">
		<Button
			iconName="subtract-minus"
			ariaLabel="Remove a server"
			disabled={value <= min}
			onClick={() => onChange(Math.max(min, value - 1))}
		/>
		<div className="w-20">
			<Input
				type="number"
				inputMode="numeric"
				ariaLabel="Number of servers"
				value={String(value)}
				onChange={({ detail }) =>
					onChange(Math.max(min, Number(detail.value) || min))
				}
			/>
		</div>
		<Button
			iconName="add-plus"
			ariaLabel="Add a server"
			onClick={() => onChange(value + 1)}
		/>
	</SpaceBetween>
);

const Feature = ({
	children,
	lead,
}: {
	children: ReactNode;
	lead?: boolean;
}) => (
	<div className="flex items-start gap-2">
		<Icon name="check" variant="success" />
		<Box
			variant="span"
			fontWeight={lead ? "bold" : undefined}
			color={lead ? undefined : "text-body-secondary"}
		>
			{children}
		</Box>
	</div>
);

const FeatureList = ({ lead, items }: { lead?: string; items: string[] }) => (
	<SpaceBetween size="xxs">
		{lead && <Feature lead>{lead}</Feature>}
		{items.map((item) => (
			<Feature key={item}>{item}</Feature>
		))}
	</SpaceBetween>
);

const Price = ({ children }: { children: ReactNode }) => (
	<Box fontSize="display-l" fontWeight="bold">
		{children}
	</Box>
);

const IntervalControl = ({
	annual,
	onChange,
}: {
	annual: boolean;
	onChange: (annual: boolean) => void;
}) => (
	<SegmentedControl
		label="Billing interval"
		selectedId={annual ? "annual" : "monthly"}
		onChange={({ detail }) => onChange(detail.selectedId === "annual")}
		options={[
			{ id: "monthly", text: "Monthly" },
			{ id: "annual", text: "Annual (20% off)" },
		]}
	/>
);

const HOBBY_FEATURES = [
	"Unlimited deployments",
	"Unlimited databases",
	"Unlimited applications",
	"Set up 1 server",
	"1 organization",
	"1 user",
	"2 environments",
	"1 volume backup per application",
	"1 backup per database",
	"1 scheduled job per application",
	"Community support",
];

const STARTUP_FEATURES = [
	"Set up to 3 servers",
	"3 organizations",
	"Unlimited users",
	"Unlimited environments",
	"Unlimited volume backups",
	"Unlimited database backups",
	"Unlimited scheduled jobs",
	"Basic RBAC (admin, developer)",
	"2FA",
	"Email and chat support",
];

const LEGACY_FEATURES = [
	"All the features of openhost",
	"Unlimited deployments",
	"Self-hosted on your own infrastructure",
	"Full access to all deployment features",
	"Backups",
	"All upcoming features",
];

type Tier = "hobby" | "startup";

const tierLabel = (tier: Tier | "legacy" | null | undefined) =>
	tier === "startup" ? "Startup" : tier === "legacy" ? "Legacy" : "Hobby";

const formatPrice = (amount: number, annual: boolean) =>
	`$${amount.toFixed(2)}/${annual ? "yr" : "mo"}`;

export const ShowBilling = () => {
	const { data: servers } = api.server.count.useQuery();
	const { data: admin } = api.user.get.useQuery();
	const { data: billingStatus } = api.stripe.getBillingStatus.useQuery();
	const { data, isPending } = api.stripe.getProducts.useQuery();
	const { mutateAsync: createCheckoutSession } =
		api.stripe.createCheckoutSession.useMutation();

	const { mutateAsync: createCustomerPortalSession } =
		api.stripe.createCustomerPortalSession.useMutation();
	const { mutateAsync: upgradeSubscription, isPending: isUpgrading } =
		api.stripe.upgradeSubscription.useMutation();
	const {
		mutateAsync: updateInvoiceNotifications,
		isPending: isUpdatingNotifications,
	} = api.stripe.updateInvoiceNotifications.useMutation();
	const utils = api.useUtils();
	const [hobbyServerQuantity, setHobbyServerQuantity] = useState(1);
	const [startupServerQuantity, setStartupServerQuantity] = useState(
		STARTUP_SERVERS_INCLUDED,
	);
	const [isAnnual, setIsAnnual] = useState(false);
	const [upgradeTier, setUpgradeTier] = useState<Tier | null>(null);
	const [upgradeServerQty, setUpgradeServerQty] = useState(3);
	/** Billing interval in the upgrade/update form; synced to current when data loads. */
	const [updateFormAnnual, setUpdateFormAnnual] = useState(false);
	const [notificationsOpen, setNotificationsOpen] = useState(false);

	useEffect(() => {
		if (data?.isAnnualCurrent !== undefined) {
			setUpdateFormAnnual(data.isAnnualCurrent);
		}
	}, [data?.isAnnualCurrent]);

	const handleCheckout = async (
		tier: "legacy" | "hobby" | "startup",
		productId: string,
	) => {
		const stripe = await stripePromise;
		const serverQuantity =
			tier === "startup" ? startupServerQuantity : hobbyServerQuantity;
		if (data && data.subscriptions.length === 0) {
			createCheckoutSession({
				tier,
				productId,
				serverQuantity,
				isAnnual,
			})
				.then(async (session) => {
					await stripe?.redirectToCheckout({
						sessionId: session.sessionId,
					});
				})
				.catch((error) =>
					notify("error", {
						header: "Couldn't start checkout",
						content: error.message,
					}),
				);
		}
	};

	const openCustomerPortal = async () => {
		const session = await createCustomerPortalSession();
		window.open(session.url);
	};

	const useNewPricing = data?.hobbyProductId && data?.startupProductId;
	const products = data?.products.filter((product) => {
		// @ts-expect-error
		const interval = product?.default_price?.recurring?.interval;
		return isAnnual ? interval === "year" : interval === "month";
	});

	const isEnterpriseCloud = admin?.user.isEnterpriseCloud ?? false;
	const canSubscribe =
		!isEnterpriseCloud &&
		(data?.subscriptions?.length ?? 0) === 0 &&
		!billingStatus?.isOnTrial &&
		!billingStatus?.hasPaymentIssue;
	const maxServers = admin?.user.serversQuantity ?? 1;
	const percentage = ((servers ?? 0) / maxServers) * 100;
	const safePercentage = Math.min(percentage, 100);
	const hasSubscription =
		!!admin?.user.stripeSubscriptionId || isEnterpriseCloud;
	const hasSubscriptions = (data?.subscriptions?.length ?? 0) > 0;
	const currentServers = admin?.user.serversQuantity ?? 0;
	const minUpgradeServers =
		upgradeTier === "startup" ? STARTUP_SERVERS_INCLUDED : 1;
	const upgradePrice =
		upgradeTier === "hobby"
			? calculatePriceHobby(upgradeServerQty, updateFormAnnual)
			: calculatePriceStartup(upgradeServerQty, updateFormAnnual);

	const changePlanForm = ({
		title,
		description,
		planLabel,
		currentSummary,
		confirmTitle,
		actionLabel,
		onConfirm,
	}: {
		title: string;
		description: ReactNode;
		planLabel: string;
		currentSummary: string;
		confirmTitle: string;
		actionLabel: string;
		onConfirm: (tier: Tier) => Promise<void>;
	}) => (
		<Container
			header={
				<Header variant="h2" description={description}>
					{title}
				</Header>
			}
		>
			<SpaceBetween size="l">
				<FormField label="Billing interval">
					<IntervalControl
						annual={updateFormAnnual}
						onChange={setUpdateFormAnnual}
					/>
				</FormField>
				<FormField label={planLabel}>
					<Tiles
						value={upgradeTier}
						onChange={({ detail }) => setUpgradeTier(detail.value as Tier)}
						columns={2}
						items={[
							{
								value: "hobby",
								label: "Hobby",
								description: "Everything an individual developer needs",
							},
							{
								value: "startup",
								label: "Startup",
								description: "Perfect for small to mid-size teams",
							},
						]}
					/>
				</FormField>
				{upgradeTier && (
					<FormField
						label="Servers"
						constraintText={
							upgradeTier === "startup"
								? `Minimum ${STARTUP_SERVERS_INCLUDED} servers.`
								: undefined
						}
						description={`$${upgradePrice.toFixed(2)} per ${updateFormAnnual ? "year" : "month"}`}
					>
						<ServerStepper
							value={upgradeServerQty}
							min={minUpgradeServers}
							onChange={setUpgradeServerQty}
						/>
					</FormField>
				)}
				{upgradeTier && (
					<DialogAction
						title={confirmTitle}
						confirmLabel={actionLabel}
						description={
							<SpaceBetween size="xs">
								<Box variant="span" fontWeight="bold">
									Current plan: {currentSummary}
								</Box>
								<Box variant="span" fontWeight="bold">
									New plan: {tierLabel(upgradeTier)} · {upgradeServerQty} server
									{upgradeServerQty !== 1 ? "s" : ""} ·{" "}
									{formatPrice(upgradePrice, updateFormAnnual)} (
									{updateFormAnnual ? "annual" : "monthly"})
								</Box>
								<Box variant="span" color="text-body-secondary">
									Stripe will prorate the change.
								</Box>
							</SpaceBetween>
						}
						onClick={async () => {
							if (!upgradeTier) return;
							await onConfirm(upgradeTier);
						}}
					>
						<Button
							variant="primary"
							loading={isUpgrading}
							disabled={
								isUpgrading ||
								(upgradeTier === "startup" &&
									upgradeServerQty < STARTUP_SERVERS_INCLUDED)
							}
						>
							{actionLabel}
						</Button>
					</DialogAction>
				)}
			</SpaceBetween>
		</Container>
	);

	const currentPlanSummary = `${tierLabel(data?.currentPlan as Tier)} · ${currentServers} server${currentServers !== 1 ? "s" : ""} · ${
		data?.currentPriceAmount != null
			? formatPrice(data.currentPriceAmount, !!data?.isAnnualCurrent)
			: ""
	} (${data?.isAnnualCurrent ? "annual" : "monthly"})`;

	return (
		<SpaceBetween size="l">
			<Header
				variant="h1"
				description="Manage your subscription and invoices."
				actions={
					hasSubscription && (
						<Button
							iconName="notification"
							onClick={() => setNotificationsOpen(true)}
						>
							Notification settings
						</Button>
					)
				}
			>
				Billing
			</Header>
			<Modal
				visible={notificationsOpen}
				onDismiss={() => setNotificationsOpen(false)}
				header="Notification settings"
				footer={
					<ModalFooter
						cancelLabel="Close"
						onCancel={() => setNotificationsOpen(false)}
					/>
				}
			>
				<FormField description="Receive email notifications for payments and failed charges.">
					<Toggle
						checked={admin?.user.sendInvoiceNotifications ?? false}
						disabled={isUpdatingNotifications}
						onChange={async ({ detail }) => {
							const checked = detail.checked;
							await updateInvoiceNotifications({ enabled: checked })
								.then(() => {
									utils.user.get.invalidate();
									notify("success", {
										header: checked
											? "Invoice notifications enabled"
											: "Invoice notifications disabled",
									});
								})
								.catch(() => {
									notify("error", {
										header: "Couldn't update invoice notifications",
									});
								});
						}}
					>
						Invoice notifications
					</Toggle>
				</FormField>
			</Modal>
			<BillingTabs>
				<SpaceBetween size="l">
					{!isEnterpriseCloud &&
						billingStatus?.hasPaymentIssue &&
						admin?.user.stripeCustomerId && (
							<Alert
								type="error"
								header="Payment failed"
								action={
									<Button onClick={() => void openCustomerPortal()}>
										Update payment method
									</Button>
								}
							>
								We couldn't charge your last invoice. Update your payment method
								to reactivate your servers.
							</Alert>
						)}
					{isEnterpriseCloud && (
						<Alert
							type="info"
							header="Enterprise Cloud plan"
							action={
								admin?.user.stripeCustomerId && (
									<Button
										iconName="external"
										iconAlign="right"
										onClick={() => void openCustomerPortal()}
									>
										Manage subscription
									</Button>
								)
							}
						>
							Your organization is on a managed Enterprise plan. Billing is
							handled separately; contact your account manager for any changes.
						</Alert>
					)}
					{!isEnterpriseCloud && billingStatus?.plan && (
						<Container
							header={
								<Header
									variant="h2"
									description="You're subscribed and billed automatically."
									actions={
										admin?.user.stripeCustomerId && (
											<Button
												iconName="external"
												iconAlign="right"
												onClick={() => void openCustomerPortal()}
											>
												Manage subscription
											</Button>
										)
									}
								>
									Current plan
								</Header>
							}
						>
							<KeyValuePairs
								columns={2}
								items={[
									{
										label: "Plan",
										value: (
											<span className="capitalize">{billingStatus.plan}</span>
										),
									},
									{
										label: "Billing interval",
										value: billingStatus.isAnnual ? "Annual" : "Monthly",
									},
								]}
							/>
						</Container>
					)}
					{hasSubscription && (
						<Container header={<Header variant="h2">Servers plan</Header>}>
							<SpaceBetween size="m">
								<ProgressBar
									value={safePercentage}
									label="Servers in use"
									description={`You have ${servers} server on your plan of ${admin?.user.serversQuantity} servers.`}
									additionalInfo={`${servers ?? 0} of ${maxServers}`}
								/>
								{admin && admin.user.serversQuantity! <= (servers ?? 0) && (
									<Alert type="warning">
										You have reached the maximum number of servers you can
										create. Upgrade your plan to add more servers.
									</Alert>
								)}
							</SpaceBetween>
						</Container>
					)}
					{!isEnterpriseCloud &&
						useNewPricing &&
						data?.currentPlan === "legacy" &&
						hasSubscriptions &&
						changePlanForm({
							title: "Upgrade your plan",
							description:
								"You're on the legacy plan. Switch to Hobby or Startup (same benefits). You can also choose annual billing (20% off). Stripe will prorate the change.",
							planLabel: "New plan",
							currentSummary: "Legacy",
							confirmTitle: "Confirm upgrade",
							actionLabel: "Upgrade plan",
							onConfirm: async (tier) => {
								try {
									await upgradeSubscription({
										tier,
										serverQuantity: upgradeServerQty,
										isAnnual: updateFormAnnual,
									});
									await utils.stripe.getProducts.invalidate();
									await utils.user.get.invalidate();
									setUpgradeTier(null);
									notify("success", { header: "Plan upgraded" });
								} catch {
									notify("error", { header: "Couldn't upgrade the plan" });
								}
							},
						})}
					{/* The Stripe customer portal can't change tier or quantity, so Hobby and Startup customers do it here. */}
					{!isEnterpriseCloud &&
						useNewPricing &&
						(data?.currentPlan === "hobby" ||
							data?.currentPlan === "startup") &&
						hasSubscriptions &&
						changePlanForm({
							title: "Change plan or number of servers",
							description: (
								<>
									Your current plan: <b>{currentPlanSummary}</b>. Add more
									servers, switch between Hobby and Startup, or change to annual
									billing (20% off). Stripe will prorate the change.
								</>
							),
							planLabel: "Plan",
							currentSummary: currentPlanSummary,
							confirmTitle: "Confirm plan change",
							actionLabel: "Update subscription",
							onConfirm: async (tier) => {
								try {
									await upgradeSubscription({
										tier,
										serverQuantity: upgradeServerQty,
										isAnnual: updateFormAnnual,
									});
									await utils.stripe.getProducts.invalidate();
									// The new quantity reaches the user record through a Stripe webhook.
									await new Promise((resolve) => setTimeout(resolve, 3000));
									await utils.user.get.invalidate();
									setUpgradeTier(null);
									notify("success", { header: "Subscription updated" });
								} catch {
									notify("error", {
										header: "Couldn't update the subscription",
									});
								}
							},
						})}
					{isPending ? (
						<Box textAlign="center" padding="l">
							<Spinner size="large" />
						</Box>
					) : useNewPricing ? (
						<Container
							header={
								<Header
									variant="h2"
									description="Choose the plan that fits your team."
									actions={
										<IntervalControl annual={isAnnual} onChange={setIsAnnual} />
									}
								>
									Plans
								</Header>
							}
						>
							<ColumnLayout columns={2} borders="vertical">
								<SpaceBetween size="m">
									<SpaceBetween size="xxs">
										<SpaceBetween direction="horizontal" size="xs">
											<Box variant="h3">Hobby</Box>
											{isAnnual && <Badge color="green">20% off</Badge>}
										</SpaceBetween>
										<Box color="text-body-secondary">
											Everything an individual developer needs
										</Box>
									</SpaceBetween>
									<div>
										<Price>
											{formatPrice(
												calculatePriceHobby(hobbyServerQuantity, isAnnual),
												isAnnual,
											)}
										</Price>
										<Box variant="small">
											Add more servers as you'd like for{" "}
											{isAnnual ? "$43.20/yr" : "$4.50/mo"}
										</Box>
										{isAnnual && (
											<Box variant="small" display="block">
												$
												{(
													calculatePriceHobby(hobbyServerQuantity, true) / 12
												).toFixed(2)}
												/mo
											</Box>
										)}
									</div>
									<FeatureList items={HOBBY_FEATURES} />
									{canSubscribe && (
										<FormField label="Servers">
											<ServerStepper
												value={hobbyServerQuantity}
												min={1}
												onChange={setHobbyServerQuantity}
											/>
										</FormField>
									)}
									{canSubscribe && (
										<Button
											fullWidth
											onClick={() =>
												handleCheckout("hobby", data!.hobbyProductId!)
											}
											disabled={hobbyServerQuantity < 1}
										>
											Get started
										</Button>
									)}
								</SpaceBetween>
								<SpaceBetween size="m">
									<SpaceBetween size="xxs">
										<SpaceBetween direction="horizontal" size="xs">
											<Box variant="h3">Startup</Box>
											<Badge color="blue">Recommended</Badge>
											{isAnnual && <Badge color="green">20% off</Badge>}
										</SpaceBetween>
										<Box color="text-body-secondary">
											Perfect for small to mid-size teams
										</Box>
									</SpaceBetween>
									<div>
										<Price>
											{formatPrice(
												calculatePriceStartup(startupServerQuantity, isAnnual),
												isAnnual,
											)}
										</Price>
										<Box variant="small">
											Add more servers as you'd like for{" "}
											{isAnnual ? "$43.20/yr" : "$4.50/mo"}
										</Box>
										{isAnnual && (
											<Box variant="small" display="block">
												$
												{(
													calculatePriceStartup(startupServerQuantity, true) /
													12
												).toFixed(2)}
												/mo
											</Box>
										)}
									</div>
									<FeatureList
										lead="All the features of Hobby, plus…"
										items={STARTUP_FEATURES}
									/>
									{canSubscribe && (
										<FormField
											label="Servers"
											constraintText={`${STARTUP_SERVERS_INCLUDED} servers included.`}
										>
											<ServerStepper
												value={startupServerQuantity}
												min={STARTUP_SERVERS_INCLUDED}
												onChange={setStartupServerQuantity}
											/>
										</FormField>
									)}
									{canSubscribe && (
										<Button
											variant="primary"
											fullWidth
											onClick={() =>
												handleCheckout("startup", data!.startupProductId!)
											}
											disabled={
												startupServerQuantity < STARTUP_SERVERS_INCLUDED
											}
										>
											Get started
										</Button>
									)}
								</SpaceBetween>
							</ColumnLayout>
						</Container>
					) : (
						<Container
							header={
								<Header
									variant="h2"
									actions={
										<IntervalControl annual={isAnnual} onChange={setIsAnnual} />
									}
								>
									Plans
								</Header>
							}
						>
							<ColumnLayout columns={3}>
								{products?.map((product) => (
									<SpaceBetween key={product.id} size="m">
										<SpaceBetween size="xxs">
											<SpaceBetween direction="horizontal" size="xs">
												<Box variant="h3">{product.name}</Box>
												{isAnnual && <Badge color="blue">Recommended</Badge>}
											</SpaceBetween>
											<Box color="text-body-secondary">
												{product.description}
											</Box>
										</SpaceBetween>
										<div>
											<Price>
												$
												{calculatePrice(hobbyServerQuantity, isAnnual).toFixed(
													2,
												)}{" "}
												USD
											</Price>
											{isAnnual && (
												<Box variant="small">
													$
													{(
														calculatePrice(hobbyServerQuantity, isAnnual) / 12
													).toFixed(2)}{" "}
													per month
												</Box>
											)}
										</div>
										<FeatureList items={LEGACY_FEATURES} />
										<FormField
											label="Servers"
											description={`${hobbyServerQuantity} servers`}
										>
											<ServerStepper
												value={hobbyServerQuantity}
												min={1}
												onChange={setHobbyServerQuantity}
											/>
										</FormField>
										{canSubscribe && (
											<Button
												variant="primary"
												fullWidth
												onClick={() => handleCheckout("legacy", product.id)}
												disabled={hobbyServerQuantity < 1}
											>
												Subscribe
											</Button>
										)}
									</SpaceBetween>
								))}
							</ColumnLayout>
						</Container>
					)}
				</SpaceBetween>
			</BillingTabs>
		</SpaceBetween>
	);
};
