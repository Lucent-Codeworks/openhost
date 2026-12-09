import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { authClient } from "~/lib/auth-client";
import { api } from "~/utils/api";

export const OtherOrganizations = () => {
	const [pending, setPending] = useState<string | null>(null);
	const { data: organizations } = api.organization.all.useQuery();
	const { data: activeOrganization } = api.organization.active.useQuery();
	const { data: invitations } = api.user.getInvitations.useQuery();
	const { mutateAsync: setDefault } = api.organization.setDefault.useMutation();

	const others =
		organizations?.filter((org) => org.id !== activeOrganization?.id) ?? [];
	if (others.length === 0 && !invitations?.length) return null;

	// Every Cloud signup gets its own default organization, so without this an
	// invited user would land back on this screen at every login.
	const switchTo = async (organizationId: string) => {
		await setDefault({ organizationId });
		await authClient.organization.setActive({ organizationId });
		window.location.reload();
	};

	const accept = async (invitationId: string, organizationId: string) => {
		setPending(invitationId);
		const { error } = await authClient.organization.acceptInvitation({
			invitationId,
		});
		if (error) {
			notify("error", {
				header: "Couldn't accept the invitation",
				content: error.message,
			});
			setPending(null);
			return;
		}
		await switchTo(organizationId);
	};

	return (
		<Container
			header={
				<Header variant="h3" description="Or continue in another organization.">
					Other organizations
				</Header>
			}
		>
			<SpaceBetween size="s">
				{invitations?.map((invitation) => (
					<Row
						key={invitation.id}
						title={invitation.organization?.name}
						subtitle={`Invitation · ${invitation.role}`}
					>
						<Button
							variant="primary"
							loading={pending === invitation.id}
							disabled={pending !== null && pending !== invitation.id}
							onClick={() => accept(invitation.id, invitation.organizationId)}
						>
							Accept
						</Button>
					</Row>
				))}
				{others.map((org) => (
					<Row key={org.id} title={org.name}>
						<Button
							loading={pending === org.id}
							disabled={pending !== null && pending !== org.id}
							onClick={() => {
								setPending(org.id);
								switchTo(org.id);
							}}
						>
							Switch
						</Button>
					</Row>
				))}
			</SpaceBetween>
		</Container>
	);
};

const Row = ({
	title,
	subtitle,
	children,
}: {
	title?: string;
	subtitle?: string;
	children: React.ReactNode;
}) => (
	<div className="flex items-center justify-between gap-4">
		<div>
			<Box fontWeight="bold">{title}</Box>
			{subtitle && (
				<Box variant="small" color="text-body-secondary">
					{subtitle}
				</Box>
			)}
		</div>
		{children}
	</div>
);
