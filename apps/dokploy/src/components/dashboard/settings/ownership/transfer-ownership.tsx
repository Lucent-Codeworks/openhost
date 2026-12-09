import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import copy from "copy-to-clipboard";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfSelect } from "~/components/kit/rhf";
import { DialogAction } from "~/components/shared/dialog-action";
import { ViewAllDialog } from "~/components/shared/view-all-dialog";
import { api, type RouterOutputs } from "~/utils/api";

const transferOwnershipSchema = z.object({
	email: z.string().min(1, "Select the new owner"),
});

type TransferOwnership = z.infer<typeof transferOwnershipSchema>;
type Recipient = RouterOutputs["ownershipTransfer"]["recipients"][number];

const nameOf = (recipient: Recipient) =>
	[recipient.firstName, recipient.lastName].filter(Boolean).join(" ");

export const TransferOwnership = () => {
	const utils = api.useUtils();
	const { data: status } = api.ownershipTransfer.status.useQuery();
	const { data: hasPassword } = api.user.hasPassword.useQuery();
	const { mutateAsync: createTransfer, isPending: isCreating } =
		api.ownershipTransfer.create.useMutation();
	const { mutateAsync: cancelTransfer, isPending: isCanceling } =
		api.ownershipTransfer.cancel.useMutation();
	const { data: recipients, isLoading: isLoadingRecipients } =
		api.ownershipTransfer.recipients.useQuery(undefined, {
			enabled: !!status?.isInstanceOwner && !status.pending,
		});
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [recipient, setRecipient] = useState<Recipient | null>(null);
	const [password, setPassword] = useState("");
	const [confirmError, setConfirmError] = useState<string | null>(null);

	const form = useForm<TransferOwnership>({
		defaultValues: { email: "" },
		resolver: zodResolver(transferOwnershipSchema),
	});
	const selectedEmail = form.watch("email");

	if (!status?.isInstanceOwner || hasPassword === undefined) {
		return null;
	}

	const pending = status.pending;
	const organizationCount = status.ownedOrganizations.length;
	const transferLink = `${window.location.origin}/ownership-transfer`;

	const recipientName = recipient ? nameOf(recipient) : "";
	const recipientOptions = (recipients ?? []).map((user) => ({
		value: user.email,
		label: nameOf(user) || user.email,
		description: nameOf(user) ? user.email : undefined,
	}));

	const closeConfirm = () => {
		setConfirmOpen(false);
		setPassword("");
		setConfirmError(null);
	};

	const onSubmit = (values: TransferOwnership) => {
		const selected = recipients?.find((user) => user.email === values.email);
		if (!selected) {
			form.setError("email", { message: "Select the new owner" });
			return;
		}
		setRecipient(selected);
		setConfirmOpen(true);
	};

	const onConfirm = async () => {
		if (!recipient || !password) return;
		setConfirmError(null);
		await createTransfer({ email: recipient.email, password })
			.then(async () => {
				closeConfirm();
				form.reset();
				notify("success", {
					header: "Ownership transfer invitation created",
					content: "The invitation link was copied to your clipboard.",
				});
				copy(transferLink);
				await utils.ownershipTransfer.status.invalidate();
			})
			.catch((error) => {
				setPassword("");
				setConfirmError(error?.message || "Error creating ownership transfer");
			});
	};

	return (
		<>
			<Container
				header={
					<Header
						variant="h2"
						description="Transfer ownership of this openhost instance and every organization you own to another user. You will stay in those organizations as a member."
					>
						Instance ownership
					</Header>
				}
			>
				<SpaceBetween size="l">
					<Box variant="p">
						{organizationCount === 0
							? "You don't own any organizations, so only instance ownership will be transferred."
							: organizationCount === 1
								? "The organization you own will be transferred."
								: `All ${organizationCount} organizations you own will be transferred.`}{" "}
						<ViewAllDialog
							items={status.ownedOrganizations.map((org) => ({
								id: org.id,
								label: org.name,
							}))}
							title="Organizations to transfer"
							noun={{ one: "organization", other: "organizations" }}
						/>
					</Box>

					{pending ? (
						<SpaceBetween size="m">
							<Alert type="info" header="Transfer pending">
								Waiting for <b>{pending.toUser.email}</b> to accept. The
								invitation expires on{" "}
								{new Date(pending.expiresAt).toLocaleString()}.
							</Alert>
							<Box float="right">
								<SpaceBetween direction="horizontal" size="xs">
									<Button
										iconName="copy"
										onClick={() => {
											copy(transferLink);
											notify("success", {
												header: "Invitation link copied to clipboard",
											});
										}}
									>
										Copy invitation link
									</Button>
									<DialogAction
										title="Cancel ownership transfer"
										description={`The invitation for ${pending.toUser.email} will stop working.`}
										confirmLabel="Cancel transfer"
										onClick={async () => {
											await cancelTransfer()
												.then(async () => {
													notify("success", {
														header: "Ownership transfer canceled",
													});
													await utils.ownershipTransfer.status.invalidate();
												})
												.catch((error) => {
													notify("error", {
														header:
															error?.message ||
															"Error canceling ownership transfer",
													});
												});
										}}
									>
										<Button loading={isCanceling}>Cancel transfer</Button>
									</DialogAction>
								</SpaceBetween>
							</Box>
						</SpaceBetween>
					) : !hasPassword ? (
						<Alert type="warning">
							Your account has no password, so ownership can't be transferred
							from here. Someone with access to the server can run{" "}
							<Box variant="code">
								pnpm run transfer-ownership &lt;email&gt;
							</Box>{" "}
							inside the openhost container instead.
						</Alert>
					) : (
						<form onSubmit={form.handleSubmit(onSubmit)}>
							<Form
								actions={
									<Button
										variant="primary"
										formAction="submit"
										disabled={!selectedEmail}
									>
										Transfer ownership
									</Button>
								}
							>
								<RhfSelect
									control={form.control}
									name="email"
									label="New owner"
									description="The user will get a pending invitation and you can share the link with them."
									options={recipientOptions}
									placeholder="Choose a user"
									filtering
									empty="No users found"
									statusType={isLoadingRecipients ? "loading" : "finished"}
								/>
							</Form>
						</form>
					)}
				</SpaceBetween>
			</Container>

			<Modal
				visible={confirmOpen}
				onDismiss={() => {
					if (!isCreating) closeConfirm();
				}}
				header="Confirm ownership transfer"
				footer={
					<ModalFooter
						onCancel={() => {
							if (!isCreating) closeConfirm();
						}}
						primaryLabel="Transfer ownership"
						onPrimary={() => void onConfirm()}
						loading={isCreating}
						disabled={!password}
					/>
				}
			>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void onConfirm();
					}}
				>
					<SpaceBetween size="l">
						<Box variant="p">
							Enter your password to send the invitation to{" "}
							<b>
								{recipientName
									? `${recipientName} (${recipient?.email})`
									: recipient?.email}
							</b>
							. Once they accept, they become the instance owner
							{organizationCount === 0
								? ""
								: organizationCount === 1
									? " and own your organization, and you become a member there"
									: ` and own all ${organizationCount} of your organizations, and you become a member in them`}
							. You can't undo this yourself.
						</Box>
						<FormField label="Your password" errorText={confirmError}>
							<Input
								type="password"
								autoComplete="current-password"
								autoFocus
								value={password}
								onChange={({ detail }) => setPassword(detail.value)}
								invalid={!!confirmError}
							/>
						</FormField>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
