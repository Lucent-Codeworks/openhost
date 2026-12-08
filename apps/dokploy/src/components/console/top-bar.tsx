import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import TopNavigation, {
	type TopNavigationProps,
} from "@cloudscape-design/components/top-navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useState } from "react";
import { openSearchCommand } from "~/components/dashboard/search-command";
import { resetPostHog } from "~/components/shared/analytics";
import { authClient } from "~/lib/auth-client";
import { setUiMode } from "~/lib/ui-mode";
import { api } from "~/utils/api";
import { useConsoleMenu } from "./console-menu";
import { notify } from "./notify";
import { ServicesPanel } from "./services-menu";
import { useFollow } from "./use-follow";

const useShortcutLabel = () => {
	const [label, setLabel] = useState("Ctrl+J");
	useEffect(() => {
		if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setLabel("⌘J");
	}, []);
	return label;
};

const SearchTrigger = () => {
	const shortcut = useShortcutLabel();
	return (
		// The field is a launcher for the command palette, not a real input;
		// opening on click (not focus) avoids reopening when focus returns.
		<div onClickCapture={openSearchCommand}>
			<Input
				type="search"
				value=""
				readOnly
				onChange={() => {}}
				onKeyDown={({ detail }) => {
					if (detail.key === "Enter" || detail.key === " ") openSearchCommand();
				}}
				placeholder={`Search projects and services (${shortcut})`}
				ariaLabel="Search projects and services"
			/>
		</div>
	);
};

type Invitation = { id: string; organizationName: string };

const useInvitations = () => {
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { refetch: refetchOrganizations } = api.organization.all.useQuery();
	const { data: invitations, refetch: refetchInvitations } =
		api.user.getInvitations.useQuery();
	const { data: ownershipTransfer } = api.ownershipTransfer.incoming.useQuery(
		undefined,
		{ enabled: isCloud === false },
	);
	const accept = async (invitationId: string) => {
		const { error } = await authClient.organization.acceptInvitation({
			invitationId,
		});
		if (error) {
			notify("error", {
				header: error.message || "Couldn't accept the invitation",
			});
			return;
		}
		notify("success", { header: "Invitation accepted" });
		await refetchInvitations();
		await refetchOrganizations();
	};
	return { invitations: invitations ?? [], ownershipTransfer, accept };
};

export const TopBar = () => {
	const router = useRouter();
	const follow = useFollow();
	const queryClient = useQueryClient();
	const { theme, setTheme } = useTheme();
	const { data: user } = api.user.get.useQuery();
	const { data: activeOrganization } = api.organization.active.useQuery();
	const { data: organizations } = api.organization.all.useQuery();
	const { help } = useConsoleMenu();
	const { invitations, ownershipTransfer, accept } = useInvitations();
	const [pending, setPending] = useState<Invitation | null>(null);
	const [servicesOpen, setServicesOpen] = useState(false);
	const closeServices = useCallback(() => setServicesOpen(false), []);
	const [accepting, setAccepting] = useState(false);

	const pendingCount = invitations.length + (ownershipTransfer ? 1 : 0);
	const fullName =
		`${user?.user?.firstName ?? ""} ${user?.user?.lastName ?? ""}`.trim();

	const onItemFollow: TopNavigationProps.MenuDropdownUtility["onItemFollow"] = (
		event,
	) => follow(event);

	const utilities: TopNavigationProps.Utility[] = [
		{
			type: "button",
			iconName: "grid-view",
			text: "Services",
			title: "Services",
			onClick: () => setServicesOpen((open) => !open),
		},
		{
			type: "menu-dropdown",
			iconName: "notification",
			ariaLabel: `Notifications, ${pendingCount} pending`,
			title: "Pending invitations",
			badge: pendingCount > 0,
			disableUtilityCollapse: true,
			onItemFollow,
			onItemClick: ({ detail }) => {
				const invitation = invitations.find((i) => i.id === detail.id);
				if (invitation) {
					setPending({
						id: invitation.id,
						organizationName: invitation.organization?.name ?? "",
					});
				}
			},
			items:
				pendingCount === 0
					? [{ id: "none", text: "No pending invitations", disabled: true }]
					: [
							...(ownershipTransfer
								? [
										{
											id: "ownership-transfer",
											text: "Instance ownership transfer",
											secondaryText: `From ${ownershipTransfer.fromUser.email}`,
											href: "/ownership-transfer",
										},
									]
								: []),
							...invitations.map((invitation) => ({
								id: invitation.id,
								text: `Join ${invitation.organization?.name ?? "organization"}`,
								secondaryText: `Role: ${invitation.role} · expires ${new Date(invitation.expiresAt).toLocaleDateString()}`,
							})),
						],
		},
		{
			type: "menu-dropdown",
			iconName: "support",
			ariaLabel: "Help",
			title: "Help",
			items: help.map((item) => ({
				id: item.name,
				text: item.name,
				href: item.url,
				external: true,
				externalIconAriaLabel: "(opens in a new tab)",
			})),
		},
		{
			type: "menu-dropdown",
			text: activeOrganization?.name ?? "Organization",
			title: "Switch organization",
			onItemClick: async ({ detail }) => {
				if (detail.id === activeOrganization?.id) return;
				await authClient.organization.setActive({ organizationId: detail.id });
				window.location.reload();
			},
			items: (organizations ?? []).map((org) => ({
				id: org.id,
				text: org.name,
				iconName: org.id === activeOrganization?.id ? "check" : undefined,
			})),
		},
		{
			type: "menu-dropdown",
			text: fullName || "Account",
			description: user?.user?.email,
			iconName: "user-profile",
			onItemFollow,
			onItemClick: async ({ detail }) => {
				if (detail.id.startsWith("theme-")) {
					setTheme(detail.id.slice("theme-".length));
				} else if (detail.id === "classic") {
					setUiMode("classic");
				} else if (detail.id === "signout") {
					await authClient.signOut();
					resetPostHog();
					queryClient.clear();
					await router.navigate({ to: "/" });
				}
			},
			items: [
				{
					id: "account",
					text: "Account",
					items: [
						{
							id: "profile",
							text: "Profile",
							href: "/dashboard/settings/profile",
						},
						{
							id: "sessions",
							text: "Sessions",
							href: "/dashboard/settings/sessions",
						},
					],
				},
				{
					id: "theme",
					text: "Theme",
					items: (["light", "dark", "system"] as const).map((mode) => ({
						id: `theme-${mode}`,
						text: mode[0]!.toUpperCase() + mode.slice(1),
						itemType: "checkbox" as const,
						checked: (theme ?? "system") === mode,
					})),
				},
				{ id: "classic", text: "Switch to classic UI" },
				{ id: "signout", text: "Sign out" },
			],
		},
	];

	return (
		<>
			<TopNavigation
				identity={{
					href: "/dashboard/home",
					title: "openhost",
					logo: { src: "/icon.svg", alt: "" },
					onFollow: follow,
				}}
				search={<SearchTrigger />}
				utilities={utilities}
				i18nStrings={{
					overflowMenuTriggerText: "More",
					overflowMenuTitleText: "All",
					overflowMenuBackIconAriaLabel: "Back",
					overflowMenuDismissIconAriaLabel: "Close menu",
				}}
			/>
			<ServicesPanel open={servicesOpen} onClose={closeServices} />
			<Modal
				visible={!!pending}
				onDismiss={() => setPending(null)}
				header="Accept invitation"
				footer={
					<Box float="right">
						<SpaceBetween direction="horizontal" size="xs">
							<Button variant="link" onClick={() => setPending(null)}>
								Cancel
							</Button>
							<Button
								variant="primary"
								loading={accepting}
								onClick={async () => {
									if (!pending) return;
									setAccepting(true);
									await accept(pending.id);
									setAccepting(false);
									setPending(null);
								}}
							>
								Accept
							</Button>
						</SpaceBetween>
					</Box>
				}
			>
				You'll join <b>{pending?.organizationName}</b> and can switch to it from
				the organization menu.
			</Modal>
		</>
	);
};
