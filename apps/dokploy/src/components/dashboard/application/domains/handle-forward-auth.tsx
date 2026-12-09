import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import Toggle from "@cloudscape-design/components/toggle";
import { type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

type Allowlist = {
	emails: string[] | null;
	groups: string[] | null;
	emailDomains: string[] | null;
};

const toText = (values: string[] | null) => (values ?? []).join("\n");

const toList = (text: string) =>
	text
		.split(/[\n,]/)
		.map((v) => v.trim())
		.filter(Boolean);

const SsoAllowlistForm = ({
	applicationId,
	initial,
}: {
	applicationId: string;
	initial: Allowlist;
}) => {
	const utils = api.useUtils();
	const [emails, setEmails] = useState(toText(initial.emails));
	const [groups, setGroups] = useState(toText(initial.groups));
	const [emailDomains, setEmailDomains] = useState(
		toText(initial.emailDomains),
	);
	const { mutateAsync: setAllowlist, isPending } =
		api.forwardAuth.setAllowlist.useMutation();

	const handleSave = async () => {
		try {
			await setAllowlist({
				applicationId,
				emails: toList(emails),
				groups: toList(groups),
				emailDomains: toList(emailDomains),
			});
			await utils.application.one.invalidate({ applicationId });
			await utils.application.readTraefikConfig.invalidate({ applicationId });
			notify("success", { header: "Access restrictions updated" });
		} catch (error) {
			notify("error", {
				header: "Error updating access restrictions",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	return (
		<SpaceBetween size="m">
			<Header
				variant="h3"
				description="Applies to every SSO-protected domain of this application and its preview deployments. Leave all empty to allow any signed-in user. When several lists are set, users must match all of them."
				actions={
					<Button loading={isPending} onClick={handleSave}>
						Save restrictions
					</Button>
				}
			>
				Access restrictions
			</Header>
			<FormField
				label="Allowed emails"
				description="Must match what your identity provider sends, including case. Only reliable if the provider verifies emails; prefer groups."
			>
				<Textarea
					value={emails}
					rows={3}
					placeholder={"jane@acme.com\njohn@acme.com"}
					onChange={({ detail }) => setEmails(detail.value)}
				/>
			</FormField>
			<FormField
				label="Allowed groups"
				description="Your identity provider must send a groups claim. Add the groups scope to the SSO provider."
			>
				<Textarea
					value={groups}
					rows={3}
					placeholder={"engineering\ndevops"}
					onChange={({ detail }) => setGroups(detail.value)}
				/>
			</FormField>
			<FormField
				label="Allowed email domains"
				description="acme.com matches only that domain; .acme.com also matches its subdomains."
			>
				<Textarea
					value={emailDomains}
					rows={2}
					placeholder="acme.com"
					onChange={({ detail }) => setEmailDomains(detail.value)}
				/>
			</FormField>
		</SpaceBetween>
	);
};

interface Props {
	domainId: string;
	applicationId: string;
	/** Replaces the default button, e.g. with a menu item. */
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleForwardAuth = ({
	domainId,
	applicationId,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const utils = api.useUtils();
	const { data: status } = api.forwardAuth.status.useQuery(
		{ domainId },
		{ enabled: visible },
	);
	const { data: application } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: visible },
	);
	const enable = api.forwardAuth.enable.useMutation();
	const disable = api.forwardAuth.disable.useMutation();

	const isEnabled = !!status?.enabled;

	const handleToggle = async (next: boolean) => {
		try {
			if (next) await enable.mutateAsync({ domainId });
			else await disable.mutateAsync({ domainId });
			notify("success", {
				header: next
					? "SSO enabled for this domain"
					: "SSO disabled for this domain",
			});
			await utils.forwardAuth.status.invalidate({ domainId });
			await utils.domain.byApplicationId.invalidate({ applicationId });
			await utils.application.readTraefikConfig.invalidate({ applicationId });
		} catch (error) {
			notify("error", {
				header: "Error updating SSO",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			) : (
				open === undefined && (
					<Button onClick={() => setVisible(true)}>SSO</Button>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="medium"
				header="SSO authentication"
				footer={
					<Box float="right">
						<Button variant="link" onClick={() => setVisible(false)}>
							Close
						</Button>
					</Box>
				}
			>
				<SpaceBetween size="l">
					<Alert type="warning" header="Requirements">
						<ol className="list-decimal pl-4">
							<li>
								The authentication proxy runs on this application's server. Set
								it up in Settings, SSO, Application authentication.
							</li>
							<li>
								This domain shares the base domain of the authentication domain,
								e.g. app.acme.com and auth.acme.com.
							</li>
						</ol>
					</Alert>
					{status && !status.enabled && !status.gateConfigured && (
						<Alert type="error">
							Application authentication isn't set up on this application's
							server yet.
						</Alert>
					)}
					{status?.gateConfigured && !status.sharesBaseDomain && (
						<Alert type="error">
							This domain isn't under the base domain of {status.authDomain}, so
							it can't be protected.
						</Alert>
					)}
					<FormField
						description={
							isEnabled
								? "Visitors sign in with your identity provider first."
								: "The domain is public."
						}
					>
						<Toggle
							checked={isEnabled}
							disabled={enable.isPending || disable.isPending}
							onChange={({ detail }) => handleToggle(detail.checked)}
						>
							Protect this domain with SSO
						</Toggle>
					</FormField>
					{isEnabled && application && (
						<SsoAllowlistForm
							key={JSON.stringify([
								application.ssoAllowedEmails,
								application.ssoAllowedGroups,
								application.ssoAllowedEmailDomains,
							])}
							applicationId={applicationId}
							initial={{
								emails: application.ssoAllowedEmails,
								groups: application.ssoAllowedGroups,
								emailDomains: application.ssoAllowedEmailDomains,
							}}
						/>
					)}
				</SpaceBetween>
			</Modal>
		</>
	);
};
