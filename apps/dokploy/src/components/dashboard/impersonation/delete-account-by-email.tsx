import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";

const CONFIRMATION_WORD = "DELETE";

export const DeleteAccountByEmail = () => {
	const [open, setOpen] = useState(false);
	const [email, setEmail] = useState("");
	const [confirmation, setConfirmation] = useState("");
	const [record, setRecord] = useState<string | null>(null);
	const { mutateAsync, isPending } =
		api.user.deleteAccountByEmail.useMutation();

	const canConfirm =
		email.trim().length > 0 && confirmation.trim() === CONFIRMATION_WORD;

	const close = () => {
		setOpen(false);
		setEmail("");
		setConfirmation("");
		setRecord(null);
	};

	const handleDelete = async () => {
		try {
			const result = await mutateAsync({ email: email.trim() });
			setRecord(JSON.stringify(result, null, 2));
			notify("success", { header: `Account ${result.email} deleted` });
		} catch (error) {
			notify("error", {
				header: "Couldn't delete the account",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	return (
		<>
			<Button onClick={() => setOpen(true)}>Delete account</Button>
			<Modal
				visible={open}
				onDismiss={close}
				header={
					<Header description="Cancels every Stripe subscription and deletes the user with all the organizations they own. Invoices stay in Stripe for accounting. Use it to fulfil data deletion requests.">
						Delete an account by email
					</Header>
				}
				footer={
					record ? (
						<ModalFooter onCancel={close} cancelLabel="Close" />
					) : (
						<ModalFooter
							onCancel={close}
							primaryLabel="Delete account"
							onPrimary={handleDelete}
							loading={isPending}
							disabled={!canConfirm}
						/>
					)
				}
			>
				{record ? (
					<SpaceBetween size="m">
						<Alert
							type="success"
							action={
								<CopyToClipboard
									variant="button"
									textToCopy={record}
									copyButtonText="Copy record"
									copySuccessText="Deletion record copied"
									copyErrorText="Couldn't copy"
								/>
							}
						>
							Deletion completed. Keep this record as evidence that the request
							was fulfilled.
						</Alert>
						<Box variant="code">
							<pre className="max-h-64 overflow-auto">{record}</pre>
						</Box>
					</SpaceBetween>
				) : (
					<SpaceBetween size="l">
						<FormField label="Account email">
							<Input
								type="email"
								autoComplete={false}
								placeholder="user@example.com"
								value={email}
								onChange={({ detail }) => setEmail(detail.value)}
							/>
						</FormField>
						<FormField
							label={
								<>
									Type <Box variant="code">{CONFIRMATION_WORD}</Box> to confirm
								</>
							}
						>
							<Input
								autoComplete={false}
								placeholder={CONFIRMATION_WORD}
								value={confirmation}
								onChange={({ detail }) => setConfirmation(detail.value)}
							/>
						</FormField>
					</SpaceBetween>
				)}
			</Modal>
		</>
	);
};
