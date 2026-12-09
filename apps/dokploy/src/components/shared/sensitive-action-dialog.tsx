import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import { useEffect, useState, useSyncExternalStore } from "react";
import { notify } from "~/components/console/notify";
import { authClient } from "~/lib/auth-client";
import {
	clearReauthContext,
	isSensitiveVerificationPending,
	resolveSensitiveVerification,
	saveReauthContext,
	subscribeSensitiveVerification,
	takeReauthContext,
} from "~/lib/sensitive-action";
import { api } from "~/utils/api";

const useRestoreOrganizationAfterReauth = () => {
	const utils = api.useUtils();

	useEffect(() => {
		const context = takeReauthContext();
		if (!context) return;

		const restore = async () => {
			const { data } = await authClient.getSession();
			if (!data) return;
			if (data.user.id !== context.userId) {
				notify("error", {
					header:
						"You signed in with a different account. The action was not verified.",
				});
				return;
			}
			if (data.session.activeOrganizationId !== context.organizationId) {
				await authClient.organization.setActive({
					organizationId: context.organizationId,
				});
				await utils.invalidate();
			}
		};
		restore().catch(() => {});
	}, [utils]);
};

const prepareReauth = async () => {
	const { data } = await authClient.getSession();
	if (data?.session.activeOrganizationId) {
		saveReauthContext({
			organizationId: data.session.activeOrganizationId,
			userId: data.user.id,
		});
	}
};

export const SensitiveActionDialog = () => {
	const open = useSyncExternalStore(
		subscribeSensitiveVerification,
		isSensitiveVerificationPending,
		() => false,
	);
	const [password, setPassword] = useState("");
	const [totpCode, setTotpCode] = useState("");
	const [isRedirecting, setIsRedirecting] = useState(false);

	useRestoreOrganizationAfterReauth();

	const {
		data: methods,
		isLoading,
		isError,
	} = api.sensitiveAction.methods.useQuery(undefined, { enabled: open });
	const verifyPassword = api.sensitiveAction.verifyPassword.useMutation();

	useEffect(() => {
		if (!open) {
			setPassword("");
			setTotpCode("");
			verifyPassword.reset();
		}
	}, [open]);

	const onPasswordSubmit = async (event: React.FormEvent) => {
		event.preventDefault();
		try {
			await verifyPassword.mutateAsync({
				password,
				totpCode: methods?.requiresTotp ? totpCode : undefined,
			});
			resolveSensitiveVerification(true);
		} catch {}
	};

	const onPasskey = async () => {
		setIsRedirecting(true);
		try {
			await prepareReauth();
			const { error } = await authClient.signIn.passkey();
			if (error) {
				const code = "code" in error ? error.code : undefined;
				if (code !== "AUTH_CANCELLED" && code !== "ERROR_CEREMONY_ABORTED") {
					notify("error", {
						header: error.message || "Passkey verification failed",
					});
				}
				clearReauthContext();
				setIsRedirecting(false);
				return;
			}
			window.location.reload();
		} catch {
			notify("error", { header: "Passkey verification failed" });
			clearReauthContext();
			setIsRedirecting(false);
		}
	};

	const onSSO = async (providerId: string) => {
		setIsRedirecting(true);
		try {
			await prepareReauth();
			const { data, error } = await authClient.signIn.sso({
				providerId,
				callbackURL: window.location.pathname + window.location.search,
			});
			if (error || !data?.url) {
				notify("error", {
					header: error?.message || "Failed to start SSO sign-in",
				});
				clearReauthContext();
				setIsRedirecting(false);
				return;
			}
			window.location.href = data.url;
		} catch {
			notify("error", { header: "Failed to start SSO sign-in" });
			clearReauthContext();
			setIsRedirecting(false);
		}
	};

	const onSocial = async (provider: "github" | "google") => {
		setIsRedirecting(true);
		try {
			await prepareReauth();
			const returnTo = window.location.pathname + window.location.search;
			const { error } = await authClient.signIn.social({
				provider,
				callbackURL: returnTo,
				errorCallbackURL: returnTo,
			});
			if (error) {
				notify("error", { header: error.message || "Failed to start sign-in" });
				clearReauthContext();
				setIsRedirecting(false);
			}
		} catch {
			notify("error", { header: "Failed to start sign-in" });
			clearReauthContext();
			setIsRedirecting(false);
		}
	};

	const hasRelogin =
		!!methods?.passkey ||
		!!methods?.ssoProviderId ||
		!!methods?.socialProviders.length;
	const hasAnyMethod = !!methods?.password || hasRelogin;

	const cancel = () => resolveSensitiveVerification(false);

	return (
		<Modal
			visible={open}
			onDismiss={() => {
				if (!isRedirecting) cancel();
			}}
			size="small"
			header={
				<Header description="This action is sensitive. Confirm it's you to continue. You won't be asked again for the next 5 minutes.">
					Confirm your identity
				</Header>
			}
			footer={
				<Box float="right">
					<Button variant="link" onClick={cancel} disabled={isRedirecting}>
						Cancel
					</Button>
				</Box>
			}
		>
			{isLoading ? (
				<Spinner />
			) : isError ? (
				<Alert type="error">
					Couldn't load your verification methods. Try again.
				</Alert>
			) : !hasAnyMethod ? (
				<Alert type="warning">
					No verification method is available for your account. Sign out and
					sign in again, then retry the action.
				</Alert>
			) : (
				<SpaceBetween size="l">
					{methods?.password && (
						<form onSubmit={onPasswordSubmit}>
							<SpaceBetween size="m">
								<FormField label="Password">
									<Input
										type="password"
										autoComplete="current-password"
										autoFocus
										value={password}
										onChange={({ detail }) => setPassword(detail.value)}
									/>
								</FormField>
								{methods.requiresTotp && (
									<FormField
										label="Authenticator code"
										constraintText="Backup codes aren't accepted here."
									>
										<Input
											value={totpCode}
											onChange={({ detail }) =>
												setTotpCode(detail.value.replace(/\D/g, "").slice(0, 6))
											}
											inputMode="numeric"
											autoComplete="one-time-code"
										/>
									</FormField>
								)}
								{verifyPassword.error && (
									<Alert type="error">{verifyPassword.error.message}</Alert>
								)}
								<Button
									variant="primary"
									fullWidth
									loading={verifyPassword.isPending}
									disabled={
										!password || (methods.requiresTotp && totpCode.length < 6)
									}
								>
									Confirm
								</Button>
							</SpaceBetween>
						</form>
					)}
					{hasRelogin && (
						<SpaceBetween size="xs">
							{methods?.password && (
								<Box textAlign="center" color="text-body-secondary">
									or
								</Box>
							)}
							{methods?.passkey && (
								<Button
									fullWidth
									iconName="key"
									onClick={onPasskey}
									disabled={isRedirecting}
								>
									Use a passkey
								</Button>
							)}
							{methods?.ssoProviderId && (
								<Button
									fullWidth
									onClick={() => onSSO(methods.ssoProviderId as string)}
									disabled={isRedirecting}
								>
									Continue with SSO
								</Button>
							)}
							{methods?.socialProviders.map((provider) => (
								<Button
									key={provider}
									fullWidth
									onClick={() => onSocial(provider)}
									disabled={isRedirecting}
								>
									Continue with {provider === "github" ? "GitHub" : "Google"}
								</Button>
							))}
							<Box variant="small" color="text-body-secondary">
								Signing in again reloads the page. Retry the action afterwards.
							</Box>
						</SpaceBetween>
					)}
				</SpaceBetween>
			)}
		</Modal>
	);
};
