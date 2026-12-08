import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { OnboardingLayout } from "~/components/layouts/onboarding-layout";
import { DialogAction } from "~/components/shared/dialog-action";
import { ViewAllDialog } from "~/components/shared/view-all-dialog";
import { api } from "~/utils/api";

export const Route = createFileRoute("/ownership-transfer")({
	beforeLoad: async ({ context }) => {
		const isCloud = await context.trpc.settings.isCloud.fetch();
		const session = isCloud
			? null
			: await context.trpc.user.session.fetch().catch(() => null);
		if (isCloud || !session) {
			throw redirect({ to: "/" });
		}
	},
	component: OwnershipTransferPage,
});

function OwnershipTransferPage() {
	return (
		<OnboardingLayout>
			<OwnershipTransfer />
		</OnboardingLayout>
	);
}

function OwnershipTransfer() {
	const navigate = useNavigate();
	const utils = api.useUtils();
	const [confirm, setConfirm] = useState<"accept" | "decline" | null>(null);
	const { data: transfer, isLoading } =
		api.ownershipTransfer.incoming.useQuery();
	const { mutateAsync: acceptTransfer } =
		api.ownershipTransfer.accept.useMutation();
	const { mutateAsync: declineTransfer } =
		api.ownershipTransfer.decline.useMutation();

	const goHome = () => navigate({ to: "/dashboard/home" });

	if (isLoading) {
		return (
			<Box textAlign="center">
				<Spinner size="large" />
			</Box>
		);
	}

	if (!transfer) {
		return (
			<Container header={<Header variant="h1">Ownership transfer</Header>}>
				<SpaceBetween size="m">
					<Alert type="info">
						You don't have a pending ownership transfer.
					</Alert>
					<Button variant="primary" onClick={goHome}>
						Go to dashboard
					</Button>
				</SpaceBetween>
			</Container>
		);
	}

	const orgCount = transfer.organizations.length;

	return (
		<Container
			header={
				<Header
					variant="h1"
					description={`Expires on ${new Date(transfer.expiresAt).toLocaleString()}.`}
				>
					Ownership transfer
				</Header>
			}
			footer={
				<Box float="right">
					<SpaceBetween direction="horizontal" size="xs">
						<Button onClick={() => setConfirm("decline")}>Decline</Button>
						<Button variant="primary" onClick={() => setConfirm("accept")}>
							Accept ownership
						</Button>
					</SpaceBetween>
				</Box>
			}
		>
			<Box variant="p">
				<Box variant="strong">{transfer.fromUser.email}</Box> wants to make you
				the owner of this instance
				{orgCount === 0
					? "."
					: orgCount === 1
						? " and its organization. They will stay in it as a member."
						: ` and all ${orgCount} of its organizations. They will stay in them as a member.`}{" "}
				<ViewAllDialog
					items={transfer.organizations.map((org) => ({
						id: org.id,
						label: org.name,
					}))}
					title="Organizations to transfer"
					noun={{ one: "organization", other: "organizations" }}
				/>
			</Box>
			<DialogAction
				open={confirm === "decline"}
				onOpenChange={(open) => !open && setConfirm(null)}
				title="Decline ownership transfer?"
				description="The current owner will keep ownership of the instance."
				confirmLabel="Decline"
				onClick={async () => {
					await declineTransfer()
						.then(async () => {
							notify("success", {
								header: "Ownership transfer declined",
								keepOnNavigate: true,
							});
							await utils.ownershipTransfer.invalidate();
							goHome();
						})
						.catch((err) => {
							notify("error", {
								header: err?.message || "Error declining ownership transfer",
							});
						});
				}}
			/>
			<DialogAction
				open={confirm === "accept"}
				onOpenChange={(open) => !open && setConfirm(null)}
				title="Accept ownership transfer?"
				description="You will become the owner of this instance and of every organization listed."
				confirmLabel="Accept ownership"
				onClick={async () => {
					await acceptTransfer()
						.then(async () => {
							notify("success", {
								header: "You are now the owner of this instance",
								keepOnNavigate: true,
							});
							await utils.invalidate();
							goHome();
						})
						.catch((err) => {
							notify("error", {
								header: err?.message || "Error accepting ownership transfer",
							});
						});
				}}
			/>
		</Container>
	);
}
