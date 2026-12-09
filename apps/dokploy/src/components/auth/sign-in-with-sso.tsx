import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { type FormEvent, type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { authClient } from "~/lib/auth-client";

interface Props {
	/** When SSO is enforced, the password form is not offered at all. */
	enforce?: boolean;
	children?: ReactNode;
}

export const SignInWithSSO = ({ enforce, children }: Props) => {
	const [email, setEmail] = useState("");
	const [isLoading, setIsLoading] = useState(false);
	const [showPassword, setShowPassword] = useState(false);

	const onSubmit = async (event?: FormEvent) => {
		event?.preventDefault();
		setIsLoading(true);
		try {
			const { data, error } = await authClient.signIn.sso({
				email: email.trim(),
				callbackURL: "/dashboard/home",
				errorCallbackURL: "/",
			});
			if (error || !data?.url) {
				notify("error", {
					header:
						error?.message === "No provider found for the issuer"
							? "No SSO provider is set up for this email domain"
							: error?.message || "Couldn't start SSO sign-in",
				});
				setIsLoading(false);
				return;
			}
			window.location.href = data.url;
		} catch {
			notify("error", { header: "Couldn't start SSO sign-in" });
			setIsLoading(false);
		}
	};

	if (!enforce && showPassword) {
		return (
			<SpaceBetween size="m">
				{children}
				<Button variant="link" onClick={() => setShowPassword(false)}>
					Sign in with SSO instead
				</Button>
			</SpaceBetween>
		);
	}

	return (
		<form onSubmit={onSubmit}>
			<SpaceBetween size="m">
				<FormField label="Work email">
					<Input
						type="email"
						autoComplete="email"
						placeholder="you@company.com"
						value={email}
						onChange={({ detail }) => setEmail(detail.value)}
					/>
				</FormField>
				<Button variant="primary" loading={isLoading} formAction="submit">
					Continue with SSO
				</Button>
				{enforce ? (
					<Box variant="small" color="text-body-secondary">
						Your administrator requires signing in with SSO.
					</Box>
				) : (
					<Button formAction="none" onClick={() => setShowPassword(true)}>
						Sign in with password
					</Button>
				)}
			</SpaceBetween>
		</form>
	);
};
