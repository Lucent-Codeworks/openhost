import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { Fingerprint } from "lucide-react";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { RelativeTime } from "~/components/console/shared/relative-time";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { DialogAction } from "~/components/shared/dialog-action";
import { authClient } from "~/lib/auth-client";
import { withSensitiveVerification } from "~/lib/sensitive-action";
import { api } from "~/utils/api";

export const ManagePasskeys = () => {
	const utils = api.useUtils();
	const [isDialogOpen, setIsDialogOpen] = useState(false);
	const { data: passkeys, isLoading } = api.user.listPasskeys.useQuery(
		undefined,
		{
			enabled: isDialogOpen,
		},
	);
	const [name, setName] = useState("");
	const [isAdding, setIsAdding] = useState(false);
	const [deletingId, setDeletingId] = useState<string | null>(null);

	const handleAddPasskey = async () => {
		setIsAdding(true);
		try {
			const result = await withSensitiveVerification(() =>
				authClient.passkey.addPasskey({
					name: name.trim() || undefined,
				}),
			);

			if (result?.error) {
				notify("error", {
					header: "Couldn't add the passkey",
					content: result.error.message,
				});
				return;
			}

			notify("success", { header: "Added passkey" });
			setName("");
			utils.user.listPasskeys.invalidate();
		} catch {
			notify("error", { header: "Couldn't add the passkey" });
		} finally {
			setIsAdding(false);
		}
	};

	const handleDeletePasskey = async (id: string) => {
		setDeletingId(id);
		try {
			const result = await withSensitiveVerification(() =>
				authClient.passkey.deletePasskey({ id }),
			);

			if (result?.error) {
				notify("error", {
					header: "Couldn't remove the passkey",
					content: result.error.message,
				});
				return;
			}

			notify("success", { header: "Removed passkey" });
			utils.user.listPasskeys.invalidate();
		} catch {
			notify("error", { header: "Couldn't remove the passkey" });
		} finally {
			setDeletingId(null);
		}
	};

	const close = () => setIsDialogOpen(false);

	return (
		<>
			<Trigger onOpen={() => setIsDialogOpen(true)}>
				<Button iconSvg={<Fingerprint />}>Passkeys</Button>
			</Trigger>
			<Modal
				visible={isDialogOpen}
				onDismiss={close}
				size="medium"
				header="Passkeys"
				footer={<ModalFooter onCancel={close} cancelLabel="Close" />}
			>
				<SpaceBetween size="l">
					<Box variant="p" color="text-body-secondary">
						Sign in without a password using your device's biometrics, a
						security key or a password manager.
					</Box>
					<Table
						variant="embedded"
						trackBy="id"
						items={passkeys ?? []}
						loading={isLoading}
						loadingText="Loading passkeys"
						columnDefinitions={[
							{
								id: "name",
								header: "Name",
								isRowHeader: true,
								cell: (passkey) => passkey.name || "Unnamed passkey",
							},
							{
								id: "type",
								header: "Type",
								cell: (passkey) => (
									<Badge color="grey">
										{passkey.deviceType === "singleDevice"
											? "Device"
											: "Synced"}
									</Badge>
								),
							},
							{
								id: "added",
								header: "Added",
								cell: (passkey) =>
									passkey.createdAt ? (
										<RelativeTime date={passkey.createdAt} />
									) : (
										"-"
									),
							},
							{
								id: "actions",
								header: "",
								cell: (passkey) => (
									<DialogAction
										title="Remove this passkey?"
										description="You won't be able to sign in with it any more. You can't undo this."
										confirmLabel="Remove"
										onClick={() => handleDeletePasskey(passkey.id)}
									>
										<Button
											variant="icon"
											iconName="remove"
											ariaLabel={`Remove ${passkey.name || "passkey"}`}
											loading={deletingId === passkey.id}
										/>
									</DialogAction>
								),
							},
						]}
						empty={
							<Box textAlign="center" color="inherit">
								<b>No passkeys</b>
								<Box variant="p" color="inherit">
									You haven't registered a passkey yet.
								</Box>
							</Box>
						}
					/>
					<form
						onSubmit={(event) => {
							event.preventDefault();
							void handleAddPasskey();
						}}
					>
						<FormField
							label={
								<span>
									Passkey name <i>- optional</i>
								</span>
							}
							stretch
							secondaryControl={
								<Button
									iconName="add-plus"
									loading={isAdding}
									onClick={() => void handleAddPasskey()}
									formAction="none"
								>
									Add passkey
								</Button>
							}
						>
							<Input
								value={name}
								onChange={({ detail }) => setName(detail.value)}
								placeholder="e.g. MacBook Touch ID"
							/>
						</FormField>
					</form>
				</SpaceBetween>
			</Modal>
		</>
	);
};
