import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { authClient } from "~/lib/auth-client";
import { api } from "~/utils/api";

const errorMessage = (error: unknown, fallback: string) =>
	error instanceof Error ? error.message : fallback;

export const DeleteAccount = () => {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [open, setOpen] = useState(false);
	const [step, setStep] = useState<"request" | "confirm">("request");
	const [password, setPassword] = useState("");
	const [code, setCode] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [expiresInMinutes, setExpiresInMinutes] = useState(10);
	const { data } = api.user.get.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: hasPassword } = api.user.hasPassword.useQuery();
	const requestCode = api.user.requestAccountDeletionCode.useMutation();
	const deleteAccount = api.user.deleteAccount.useMutation();

	const email = data?.user?.email ?? "";
	const isBusy = requestCode.isPending || deleteAccount.isPending;

	if (!isCloud || !data || data.role !== "owner" || hasPassword === undefined) {
		return null;
	}

	const close = () => {
		if (isBusy) return;
		setOpen(false);
		setStep("request");
		setPassword("");
		setCode("");
		setError(null);
	};

	const handleRequestCode = async () => {
		setError(null);
		try {
			const result = await requestCode.mutateAsync(
				hasPassword ? { password } : {},
			);
			setExpiresInMinutes(result.expiresInMinutes);
			setCode("");
			setStep("confirm");
			notify("success", { header: `Sent a confirmation code to ${email}` });
		} catch (error) {
			setError(errorMessage(error, "Error sending the confirmation code"));
		}
	};

	const handleDelete = async () => {
		setError(null);
		try {
			await deleteAccount.mutateAsync({ code });
			notify("success", {
				header: "Deleted your account",
				keepOnNavigate: true,
			});
			await authClient.signOut().catch(() => undefined);
			queryClient.clear();
			navigate({ to: "/" });
		} catch (error) {
			setError(errorMessage(error, "Error deleting account"));
		}
	};

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Permanently remove your account and all the data associated with it."
					actions={
						<Button onClick={() => setOpen(true)}>Delete account</Button>
					}
				>
					Delete account
				</Header>
			}
		>
			<Box variant="div" color="text-body-secondary">
				<ul className="list-disc space-y-1 pl-5">
					<li>
						Active subscriptions are cancelled immediately. Invoices already
						issued are kept for accounting.
					</li>
					<li>
						Every organization you own is deleted, including its projects,
						services, environments, domains and server connections.
					</li>
					<li>
						In organizations you belong to but don't own, only your membership,
						API keys and the Git providers you connected are removed.
						Applications using those providers keep running but must be
						reconnected to redeploy.
					</li>
					<li>Containers already running on your servers aren't touched.</li>
					<li>
						We email a confirmation code to <b>{email}</b> before anything is
						deleted.
					</li>
					<li>You can't undo this.</li>
				</ul>
			</Box>
			<Modal
				visible={open}
				onDismiss={close}
				header="Delete your account?"
				footer={
					step === "request" ? (
						<ModalFooter
							onCancel={close}
							primaryLabel="Send confirmation code"
							onPrimary={() => void handleRequestCode()}
							loading={requestCode.isPending}
							disabled={
								deleteAccount.isPending ||
								(hasPassword && password.length === 0)
							}
						/>
					) : (
						<ModalFooter
							onCancel={close}
							primaryLabel="Delete account"
							onPrimary={() => void handleDelete()}
							loading={deleteAccount.isPending}
							disabled={requestCode.isPending || code.length !== 6}
						/>
					)
				}
			>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						if (step === "request") void handleRequestCode();
						else if (code.length === 6) void handleDelete();
					}}
				>
					<SpaceBetween size="l">
						<Box variant="p">
							{step === "request"
								? `This permanently deletes your account and every organization you own. We'll send a confirmation code to ${email}.`
								: `Enter the ${expiresInMinutes}-minute code we sent to ${email} to confirm the deletion.`}
						</Box>
						{error && (
							<Alert type="error" header="Couldn't delete your account">
								{error}
							</Alert>
						)}
						{step === "request" && hasPassword && (
							<FormField label="Password">
								<Input
									type="password"
									autoComplete="current-password"
									placeholder="Enter your password"
									value={password}
									onChange={({ detail }) => setPassword(detail.value)}
									autoFocus
								/>
							</FormField>
						)}
						{step === "confirm" && (
							<FormField
								label="Confirmation code"
								secondaryControl={
									<Button
										variant="link"
										formAction="none"
										disabled={isBusy}
										onClick={() => void handleRequestCode()}
									>
										Resend code
									</Button>
								}
							>
								<Input
									inputMode="numeric"
									autoComplete="one-time-code"
									placeholder="123456"
									value={code}
									onChange={({ detail }) =>
										setCode(detail.value.replace(/\D/g, "").slice(0, 6))
									}
									autoFocus
								/>
							</FormField>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</Container>
	);
};
