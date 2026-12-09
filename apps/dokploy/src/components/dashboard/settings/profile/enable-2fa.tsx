import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import copy from "copy-to-clipboard";
import { Fingerprint } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { authClient } from "~/lib/auth-client";
import { withSensitiveVerification } from "~/lib/sensitive-action";
import { api } from "~/utils/api";

const PasswordSchema = z.object({
	password: z.string().min(8, {
		message: "Password is required",
	}),
	issuer: z.string().optional(),
});

type TwoFactorSetupData = {
	qrCodeUrl: string;
	secret: string;
	totpURI: string;
};

type PasswordForm = z.infer<typeof PasswordSchema>;

export const USERNAME_PLACEHOLDER = "%username%";
export const DATE_PLACEHOLDER = "%date%";
export const BACKUP_CODES_PLACEHOLDER = "%backupCodes%";

export const backupCodeTemplate = `openhost - BACKUP VERIFICATION CODES

Points to note
--------------
# Each code can be used only once.
# Do not share these codes with anyone.

Generated codes
---------------
Username: ${USERNAME_PLACEHOLDER}
Generated on: ${DATE_PLACEHOLDER}


${BACKUP_CODES_PLACEHOLDER}
`;

const formatBackupCodes = (codes: string[], email: string, date: Date) =>
	backupCodeTemplate
		.replace(USERNAME_PLACEHOLDER, email || "unknown")
		.replace(DATE_PLACEHOLDER, date.toLocaleString())
		.replace(
			BACKUP_CODES_PLACEHOLDER,
			codes.map((code, index) => ` ${index + 1}. ${code}`).join("\n"),
		);

export const downloadBackupCodes = (codes: string[], email: string) => {
	if (codes.length === 0) {
		notify("error", { header: "No backup codes to download" });
		return;
	}
	const date = new Date();
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	const blob = new Blob([formatBackupCodes(codes, email, date)], {
		type: "text/plain",
	});
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = `dokploy-2fa-backup-codes-${year}${month}${day}.txt`;
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	URL.revokeObjectURL(url);
};

export const copyBackupCodes = (codes: string[], email: string) => {
	copy(formatBackupCodes(codes, email, new Date()));
	notify("success", { header: "Copied backup codes to the clipboard" });
};

/** Backup codes in a two-column grid, with copy and download actions. */
export const BackupCodes = ({
	codes,
	email,
	description,
}: {
	codes: string[];
	email: string;
	description: string;
}) => (
	<Container
		header={
			<Header
				variant="h3"
				description={description}
				actions={
					<SpaceBetween direction="horizontal" size="xs">
						<Button
							iconName="copy"
							formAction="none"
							onClick={() => copyBackupCodes(codes, email)}
						>
							Copy
						</Button>
						<Button
							iconName="download"
							formAction="none"
							onClick={() => downloadBackupCodes(codes, email)}
						>
							Download
						</Button>
					</SpaceBetween>
				}
			>
				Backup codes
			</Header>
		}
	>
		<div className="grid grid-cols-2 gap-2">
			{codes.map((code, index) => (
				<Box key={`${code}-${index}`} variant="code" textAlign="center">
					{code}
				</Box>
			))}
		</div>
	</Container>
);

export const Enable2FA = () => {
	const utils = api.useUtils();
	const [data, setData] = useState<TwoFactorSetupData | null>(null);
	const [backupCodes, setBackupCodes] = useState<string[]>([]);
	const [isDialogOpen, setIsDialogOpen] = useState(false);
	const [step, setStep] = useState<"password" | "verify">("password");
	const [isPasswordLoading, setIsPasswordLoading] = useState(false);
	const [isVerifying, setIsVerifying] = useState(false);
	const [verifyError, setVerifyError] = useState<string | null>(null);
	const [otpValue, setOtpValue] = useState("");
	const { data: currentUser } = api.user.get.useQuery();
	const email = currentUser?.user?.email ?? "";

	const passwordForm = useForm<PasswordForm>({
		resolver: zodResolver(PasswordSchema),
		defaultValues: {
			password: "",
		},
	});

	useEffect(() => {
		if (!isDialogOpen) {
			setStep("password");
			setData(null);
			setBackupCodes([]);
			setOtpValue("");
			setVerifyError(null);
			passwordForm.reset({
				password: "",
				issuer: "",
			});
		}
	}, [isDialogOpen, passwordForm]);

	useEffect(() => {
		if (step === "verify") {
			setOtpValue("");
		}
	}, [step]);

	const handleVerifySubmit = async () => {
		if (otpValue.length !== 6) return;
		setIsVerifying(true);
		setVerifyError(null);
		try {
			const result = await authClient.twoFactor.verifyTotp({
				code: otpValue,
			});

			if (result.error) {
				if (result.error.code === "INVALID_CODE") {
					setVerifyError("Invalid verification code");
					return;
				}

				throw result.error;
			}

			if (!result.data) {
				throw new Error("No response received from server");
			}

			notify("success", { header: "Turned on two-factor authentication" });
			utils.user.get.invalidate();
			setIsDialogOpen(false);
		} catch (error) {
			if (error instanceof Error) {
				setVerifyError(
					error.message === "Failed to fetch"
						? "Connection error. Check your internet connection."
						: error.message,
				);
			} else {
				setVerifyError("Error verifying 2FA code");
			}
		} finally {
			setIsVerifying(false);
		}
	};

	const handlePasswordSubmit = async (formData: PasswordForm) => {
		setIsPasswordLoading(true);
		try {
			const { data: enableData, error } = await withSensitiveVerification(() =>
				authClient.twoFactor.enable({
					password: formData.password,
					issuer: formData.issuer,
				}),
			);

			if (!enableData) {
				throw new Error(error?.message || "Error enabling 2FA");
			}

			if (enableData.backupCodes) {
				setBackupCodes(enableData.backupCodes);
			}

			if (enableData.totpURI) {
				const qrCodeUrl = await QRCode.toDataURL(enableData.totpURI);

				setData({
					qrCodeUrl,
					secret: enableData.totpURI.split("secret=")[1]?.split("&")[0] || "",
					totpURI: enableData.totpURI,
				});

				setStep("verify");
			} else {
				throw new Error("No TOTP URI received from server");
			}
		} catch (error) {
			passwordForm.setError("password", {
				message:
					error instanceof Error ? error.message : "Error setting up 2FA",
			});
		} finally {
			setIsPasswordLoading(false);
		}
	};

	const submitPassword = passwordForm.handleSubmit(handlePasswordSubmit);
	const close = () => setIsDialogOpen(false);

	return (
		<>
			<Trigger onOpen={() => setIsDialogOpen(true)}>
				<Button iconSvg={<Fingerprint />}>Enable 2FA</Button>
			</Trigger>
			<Modal
				visible={isDialogOpen}
				onDismiss={close}
				size="medium"
				header="Set up two-factor authentication"
				footer={
					step === "password" ? (
						<ModalFooter
							onCancel={close}
							primaryLabel="Continue"
							onPrimary={() => void submitPassword()}
							loading={isPasswordLoading}
						/>
					) : (
						<ModalFooter
							onCancel={close}
							primaryLabel="Enable 2FA"
							onPrimary={() => void handleVerifySubmit()}
							loading={isVerifying}
							disabled={otpValue.length !== 6}
						/>
					)
				}
			>
				{step === "password" ? (
					<form
						onSubmit={(event) => {
							event.preventDefault();
							void submitPassword();
						}}
					>
						<SpaceBetween size="l">
							<Box variant="p" color="text-body-secondary">
								Enter your password to begin setting up two-factor
								authentication.
							</Box>
							<RhfInput
								control={passwordForm.control}
								name="password"
								label="Password"
								type="password"
								placeholder="Enter your password"
								autoFocus
							/>
							<RhfInput
								control={passwordForm.control}
								name="issuer"
								label="Issuer"
								optional
								description="A custom issuer identifies this service in your authenticator app."
								placeholder="Enter your issuer"
							/>
						</SpaceBetween>
					</form>
				) : (
					<form
						onSubmit={(event) => {
							event.preventDefault();
							void handleVerifySubmit();
						}}
					>
						<SpaceBetween size="l">
							{/* ph-no-capture keeps the TOTP secret, QR code and backup codes out of session replay. */}
							<div className="ph-no-capture">
								{data?.qrCodeUrl ? (
									<SpaceBetween size="l">
										<Container>
											<SpaceBetween size="s" alignItems="center">
												<Box variant="strong">
													Scan this QR code with your authenticator app
												</Box>
												{/** biome-ignore lint/performance/noImgElement: a generated data URL */}
												<img
													src={data.qrCodeUrl}
													alt="2FA QR code"
													className="h-48 w-48"
												/>
												<Box
													variant="small"
													color="text-body-secondary"
													textAlign="center"
												>
													Can't scan the QR code? Enter this key instead:
												</Box>
												<Box variant="code">{data.secret}</Box>
											</SpaceBetween>
										</Container>
										{backupCodes.length > 0 && (
											<BackupCodes
												codes={backupCodes}
												email={email}
												description="Save these codes in a secure place. You can use them to sign in if you lose access to your authenticator device."
											/>
										)}
									</SpaceBetween>
								) : (
									<Box textAlign="center" padding="xxl">
										<Spinner size="large" />
									</Box>
								)}
							</div>
							{verifyError && (
								<Alert type="error" header="Couldn't verify the code">
									{verifyError}
								</Alert>
							)}
							<FormField
								label="Verification code"
								description="Enter the 6-digit code from your authenticator app."
							>
								<Input
									value={otpValue}
									onChange={({ detail }) =>
										setOtpValue(detail.value.replace(/\D/g, "").slice(0, 6))
									}
									inputMode="numeric"
									autoComplete="one-time-code"
									placeholder="123456"
									autoFocus
								/>
							</FormField>
						</SpaceBetween>
					</form>
				)}
			</Modal>
		</>
	);
};
