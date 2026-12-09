import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { DialogAction } from "~/components/shared/dialog-action";
import { authClient } from "~/lib/auth-client";
import { withSensitiveVerification } from "~/lib/sensitive-action";
import { api } from "~/utils/api";
import { BackupCodes } from "./enable-2fa";

const PasswordSchema = z.object({
	password: z.string().min(8, {
		message: "Password is required",
	}),
});

type PasswordForm = z.infer<typeof PasswordSchema>;
type Step = "password" | "actions" | "backup-codes";

const HEADERS: Record<Step, string> = {
	password: "Verify your identity",
	actions: "Two-factor authentication",
	"backup-codes": "New backup codes",
};

export const Configure2FA = () => {
	const utils = api.useUtils();
	const { data: currentUser } = api.user.get.useQuery();
	const [isDialogOpen, setIsDialogOpen] = useState(false);
	const [step, setStep] = useState<Step>("password");
	const [password, setPassword] = useState("");
	const [backupCodes, setBackupCodes] = useState<string[]>([]);
	const [showDisableConfirm, setShowDisableConfirm] = useState(false);
	const [isRegenerating, setIsRegenerating] = useState(false);

	const form = useForm<PasswordForm>({
		resolver: zodResolver(PasswordSchema),
		defaultValues: {
			password: "",
		},
	});

	useEffect(() => {
		if (!isDialogOpen) {
			setStep("password");
			setPassword("");
			setBackupCodes([]);
			form.reset();
		}
	}, [isDialogOpen, form]);

	const handlePasswordSubmit = async (formData: PasswordForm) => {
		setIsRegenerating(true);
		try {
			// Generating backup codes is the only call that both checks the
			// password and confirms 2FA is on, so it doubles as verification.
			const result = await withSensitiveVerification(() =>
				authClient.twoFactor.generateBackupCodes({
					password: formData.password,
				}),
			);

			if (result.error) {
				form.setError("password", { message: result.error.message });
				return;
			}

			setPassword(formData.password);
			setStep("actions");
		} catch (error) {
			form.setError("password", {
				message: error instanceof Error ? error.message : "Incorrect password",
			});
		} finally {
			setIsRegenerating(false);
		}
	};

	const handleRegenerateBackupCodes = async () => {
		setIsRegenerating(true);
		try {
			const result = await withSensitiveVerification(() =>
				authClient.twoFactor.generateBackupCodes({ password }),
			);

			if (result.error) {
				notify("error", {
					header: "Couldn't regenerate backup codes",
					content: result.error.message,
				});
				return;
			}

			if (result.data?.backupCodes) {
				setBackupCodes(result.data.backupCodes);
				setStep("backup-codes");
				notify("success", { header: "Regenerated backup codes" });
			}
		} catch (error) {
			notify("error", {
				header: "Couldn't regenerate backup codes",
				content: error instanceof Error ? error.message : undefined,
			});
		} finally {
			setIsRegenerating(false);
		}
	};

	const handleDisable2FA = async () => {
		try {
			const result = await withSensitiveVerification(() =>
				authClient.twoFactor.disable({ password }),
			);

			if (result.error) {
				notify("error", {
					header: "Couldn't turn off two-factor authentication",
					content: result.error.message,
				});
				return;
			}

			notify("success", { header: "Turned off two-factor authentication" });
			utils.user.get.invalidate();
			setIsDialogOpen(false);
			setShowDisableConfirm(false);
		} catch {
			notify("error", {
				header: "Couldn't turn off two-factor authentication",
				content: "Try again.",
			});
		}
	};

	const close = () => setIsDialogOpen(false);
	const submitPassword = form.handleSubmit(handlePasswordSubmit);

	const footer =
		step === "password" ? (
			<ModalFooter
				onCancel={close}
				primaryLabel="Continue"
				onPrimary={() => void submitPassword()}
				loading={isRegenerating}
			/>
		) : step === "actions" ? (
			<ModalFooter onCancel={close} cancelLabel="Close" />
		) : (
			<ModalFooter
				onCancel={() => setStep("actions")}
				cancelLabel="Back"
				primaryLabel="Done"
				onPrimary={close}
			/>
		);

	return (
		<>
			<Trigger onOpen={() => setIsDialogOpen(true)}>
				<Button iconSvg={<KeyRound />}>Manage 2FA</Button>
			</Trigger>
			<Modal
				visible={isDialogOpen}
				onDismiss={close}
				size="medium"
				header={HEADERS[step]}
				footer={footer}
			>
				{step === "password" && (
					<form
						onSubmit={(event) => {
							event.preventDefault();
							void submitPassword();
						}}
					>
						<SpaceBetween size="l">
							<Box variant="p" color="text-body-secondary">
								Enter your password to manage two-factor authentication.
							</Box>
							<RhfInput
								control={form.control}
								name="password"
								label="Password"
								type="password"
								placeholder="Enter your password"
								autoFocus
							/>
						</SpaceBetween>
					</form>
				)}

				{step === "actions" && (
					<ColumnLayout columns={2} borders="vertical">
						<SpaceBetween size="s">
							<Box variant="h3">Regenerate backup codes</Box>
							<Box variant="p" color="text-body-secondary">
								Replace your backup codes with new ones. Your previous codes
								stop working.
							</Box>
							<Button
								iconName="refresh"
								loading={isRegenerating}
								onClick={() => void handleRegenerateBackupCodes()}
							>
								Regenerate backup codes
							</Button>
						</SpaceBetween>
						<SpaceBetween size="s">
							<Box variant="h3">Turn off 2FA</Box>
							<Box variant="p" color="text-body-secondary">
								Remove two-factor authentication from your account. Your account
								will be less secure.
							</Box>
							<Button onClick={() => setShowDisableConfirm(true)}>
								Disable 2FA
							</Button>
						</SpaceBetween>
					</ColumnLayout>
				)}

				{step === "backup-codes" && (
					<div className="ph-no-capture">
						<BackupCodes
							codes={backupCodes}
							email={currentUser?.user?.email ?? ""}
							description="Save these codes in a secure place. You can use them to sign in if you lose access to your authenticator device. Each code works once."
						/>
					</div>
				)}
			</Modal>

			<DialogAction
				open={showDisableConfirm}
				onOpenChange={setShowDisableConfirm}
				title="Disable two-factor authentication?"
				description="Your account will be less secure without two-factor authentication."
				confirmLabel="Disable 2FA"
				onClick={handleDisable2FA}
			/>
		</>
	);
};
