import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import Popover from "@cloudscape-design/components/popover";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { SignInWithSSO } from "~/components/auth/sign-in-with-sso";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { OnboardingLayout } from "~/components/layouts/onboarding-layout";
import { authClient } from "~/lib/auth-client";
import { api } from "~/utils/api";

const LoginSchema = z.object({
	email: z.string().trim().email(),
	password: z.string().min(8),
});

type LoginForm = z.infer<typeof LoginSchema>;

export const Route = createFileRoute("/")({
	validateSearch: (search: Record<string, unknown>): { error?: string } => ({
		error: typeof search.error === "string" ? search.error : undefined,
	}),
	beforeLoad: async ({ context }) => {
		const isCloud = await context.trpc.settings.isCloud.fetch();
		if (!isCloud && !(await context.trpc.settings.isAdminPresent.fetch())) {
			throw redirect({ to: "/register" });
		}
		const session = await context.trpc.user.session.fetch().catch(() => null);
		if (session) {
			throw redirect({ to: "/dashboard/home" });
		}
		return { isCloud };
	},
	loader: async ({ context }) => {
		await Promise.all([context.trpc.sso.showSignInWithSSO.prefetch()]);
		const enforceSSO = context.isCloud
			? false
			: await context.trpc.sso.enforceSSO.fetch().catch(() => false);
		return { IS_CLOUD: context.isCloud, enforceSSO };
	},
	component: LoginPage,
});

function LoginPage() {
	return (
		<OnboardingLayout>
			<Home />
		</OnboardingLayout>
	);
}

function Home() {
	const { IS_CLOUD, enforceSSO } = Route.useLoaderData();
	const { error: queryError } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const follow = useFollow();
	const queryClient = useQueryClient();
	const { data: showSignInWithSSO } = api.sso.showSignInWithSSO.useQuery();
	const [isLoginLoading, setIsLoginLoading] = useState(false);
	const [isPasskeyLoading, setIsPasskeyLoading] = useState(false);
	const [isTwoFactorLoading, setIsTwoFactorLoading] = useState(false);
	const [isBackupCodeLoading, setIsBackupCodeLoading] = useState(false);
	const [isTwoFactor, setIsTwoFactor] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [twoFactorCode, setTwoFactorCode] = useState("");
	const [isBackupCodeModalOpen, setIsBackupCodeModalOpen] = useState(false);
	const [backupCode, setBackupCode] = useState("");

	const loginForm = useForm<LoginForm>({
		resolver: zodResolver(LoginSchema),
		defaultValues: {
			email: "",
			password: "",
		},
	});

	useEffect(() => {
		if (!queryError) return;

		const normalized = queryError.replace(/[+_]/g, " ").toLowerCase();

		setError(
			normalized.includes("account not linked")
				? "This account already exists but isn't linked to that sign-in provider yet. Contact your administrator to link it."
				: normalized.includes("account deactivated")
					? "Your account was deactivated after 6 months without an active plan. Contact support to reactivate it."
					: normalized.includes("access denied")
						? "Access was denied by the identity provider."
						: "We couldn't complete sign-in. Please try again or contact your administrator.",
		);

		navigate({
			search: (prev) => ({ ...prev, error: undefined }),
			replace: true,
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [queryError]);

	const goToDashboard = async () => {
		await queryClient.invalidateQueries({ refetchType: "none" });
		await navigate({ to: "/dashboard/home" });
	};

	const onSubmit = async (values: LoginForm) => {
		setIsLoginLoading(true);
		try {
			const { data, error } = await authClient.signIn.email({
				email: values.email,
				password: values.password,
			});

			if (error) {
				const isEmailNotVerified =
					error.code === "EMAIL_NOT_VERIFIED" ||
					error.message?.toLowerCase().includes("email not verified");
				if (isEmailNotVerified) {
					const msg =
						"Your email is not verified. We've sent a new verification link to your email.";
					notify("info", { header: msg });
					setError(msg);
					return;
				}
				setError(error.message || "An error occurred while logging in");
				return;
			}

			if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
				setTwoFactorCode("");
				setIsTwoFactor(true);

				return;
			}
			await goToDashboard();
		} catch {
			notify("error", { header: "An error occurred while logging in" });
		} finally {
			setIsLoginLoading(false);
		}
	};
	const onPasskeySignIn = async () => {
		setIsPasskeyLoading(true);
		try {
			const { data, error } = await authClient.signIn.passkey();

			if (error) {
				const errorCode = "code" in error ? error.code : undefined;
				if (
					errorCode !== "AUTH_CANCELLED" &&
					errorCode !== "ERROR_CEREMONY_ABORTED"
				) {
					notify("error", {
						header: error.message || "Failed to sign in with passkey",
					});
					setError(error.message || "Failed to sign in with passkey");
				}
				return;
			}

			if (data) {
				await goToDashboard();
			}
		} catch {
			notify("error", {
				header: "An error occurred while signing in with passkey",
			});
		} finally {
			setIsPasskeyLoading(false);
		}
	};

	const onTwoFactorSubmit = async (e?: React.FormEvent) => {
		e?.preventDefault();
		if (twoFactorCode.length !== 6) {
			notify("error", { header: "Please enter a valid 6-digit code" });
			return;
		}
		await verifyTwoFactorCode(twoFactorCode);
	};

	const verifyTwoFactorCode = async (code: string) => {
		if (isTwoFactorLoading) return;

		setIsTwoFactorLoading(true);
		try {
			const { error } = await authClient.twoFactor.verifyTotp({ code });

			if (error) {
				setError(error.message || "An error occurred while verifying 2FA code");
				return;
			}
			await goToDashboard();
		} catch {
			notify("error", { header: "An error occurred while verifying 2FA code" });
		} finally {
			setIsTwoFactorLoading(false);
		}
	};

	const onBackupCodeSubmit = async (e?: React.FormEvent) => {
		e?.preventDefault();
		if (backupCode.length < 8) {
			notify("error", { header: "Please enter a valid backup code" });
			return;
		}

		setIsBackupCodeLoading(true);
		try {
			const { error } = await authClient.twoFactor.verifyBackupCode({
				code: backupCode.trim(),
			});

			if (error) {
				setError(
					error.message || "An error occurred while verifying backup code",
				);
				return;
			}
			await goToDashboard();
		} catch {
			notify("error", {
				header: "An error occurred while verifying backup code",
			});
		} finally {
			setIsBackupCodeLoading(false);
		}
	};

	const loginContent = (
		<form method="post" onSubmit={loginForm.handleSubmit(onSubmit)}>
			<SpaceBetween size="m">
				<RhfInput
					control={loginForm.control}
					name="email"
					label="Email"
					type="email"
					placeholder="you@example.com"
					autoComplete="username"
				/>
				<RhfInput
					control={loginForm.control}
					name="password"
					label="Password"
					type="password"
					autoComplete="current-password"
				/>
				<Button variant="primary" formAction="submit" loading={isLoginLoading}>
					Sign in
				</Button>
				<Button
					formAction="none"
					iconName="key"
					onClick={onPasskeySignIn}
					loading={isPasskeyLoading}
				>
					Sign in with a passkey
				</Button>
			</SpaceBetween>
		</form>
	);

	const closeBackupCode = () => {
		setIsBackupCodeModalOpen(false);
		setBackupCode("");
	};

	return (
		<Container
			header={
				<Header
					variant="h1"
					description={
						isTwoFactor
							? "Enter the 6-digit code from your authenticator app."
							: "Enter your email and password to sign in."
					}
				>
					{isTwoFactor ? "Two-factor authentication" : "Sign in"}
				</Header>
			}
			footer={
				<SpaceBetween direction="horizontal" size="l">
					{IS_CLOUD && (
						<Link href="/register" onFollow={follow}>
							Create an account
						</Link>
					)}
					{IS_CLOUD ? (
						<Link href="/send-reset-password" onFollow={follow}>
							Lost your password?
						</Link>
					) : (
						<Popover
							triggerType="text"
							header="Reset a password"
							content="An administrator can generate a new password by running the reset-password script on the server."
						>
							Lost your password?
						</Popover>
					)}
				</SpaceBetween>
			}
		>
			<SpaceBetween size="m">
				{error && <Alert type="error">{error}</Alert>}
				{!isTwoFactor ? (
					enforceSSO ? (
						<SignInWithSSO enforce />
					) : showSignInWithSSO ? (
						<SignInWithSSO>{loginContent}</SignInWithSSO>
					) : (
						loginContent
					)
				) : (
					<form method="post" onSubmit={onTwoFactorSubmit} autoComplete="on">
						<SpaceBetween size="m">
							<FormField
								label="Authentication code"
								secondaryControl={
									<Button
										variant="inline-link"
										formAction="none"
										onClick={() => setIsBackupCodeModalOpen(true)}
									>
										Use a backup code
									</Button>
								}
							>
								<Input
									name="totp"
									value={twoFactorCode}
									onChange={({ detail }) => {
										const code = detail.value.replace(/\D/g, "").slice(0, 6);
										setTwoFactorCode(code);
										if (code.length === 6) verifyTwoFactorCode(code);
									}}
									autoComplete="one-time-code"
									inputMode="numeric"
									readOnly={isTwoFactorLoading}
									autoFocus
									placeholder="123456"
								/>
							</FormField>
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									formAction="none"
									onClick={() => {
										setIsTwoFactor(false);
										setTwoFactorCode("");
									}}
								>
									Back
								</Button>
								<Button
									variant="primary"
									formAction="submit"
									loading={isTwoFactorLoading}
								>
									Verify
								</Button>
							</SpaceBetween>
						</SpaceBetween>
					</form>
				)}
			</SpaceBetween>
			<Modal
				visible={isBackupCodeModalOpen}
				onDismiss={closeBackupCode}
				header={
					<Header description="Use one of the backup codes you saved when you set up two-factor authentication.">
						Enter a backup code
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={closeBackupCode}
						primaryLabel="Verify"
						onPrimary={() => onBackupCodeSubmit()}
						loading={isBackupCodeLoading}
					/>
				}
			>
				<form method="post" onSubmit={onBackupCodeSubmit}>
					<FormField label="Backup code">
						<Input
							value={backupCode}
							onChange={({ detail }) => setBackupCode(detail.value)}
							autoFocus
						/>
					</FormField>
				</form>
			</Modal>
		</Container>
	);
}
