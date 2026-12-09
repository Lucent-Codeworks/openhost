import { KeyRound } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

interface Props {
	/** When SSO is enforced, the password form is not offered at all. */
	enforce?: boolean;
	children?: ReactNode;
}

export const SignInWithSSO = ({ enforce, children }: Props) => {
	const [email, setEmail] = useState("");
	const [isLoading, setIsLoading] = useState(false);
	const [showPassword, setShowPassword] = useState(false);

	const onSubmit = async (event: FormEvent) => {
		event.preventDefault();
		setIsLoading(true);
		try {
			const { data, error } = await authClient.signIn.sso({
				email: email.trim(),
				callbackURL: "/dashboard/home",
				errorCallbackURL: "/",
			});
			if (error || !data?.url) {
				toast.error(
					error?.message === "No provider found for the issuer"
						? "No SSO provider is set up for this email domain"
						: error?.message || "Could not start SSO sign-in",
				);
				setIsLoading(false);
				return;
			}
			window.location.href = data.url;
		} catch {
			toast.error("Could not start SSO sign-in");
			setIsLoading(false);
		}
	};

	if (!enforce && showPassword) {
		return (
			<div className="space-y-4">
				{children}
				<Button
					type="button"
					variant="ghost"
					className="w-full"
					onClick={() => setShowPassword(false)}
				>
					<KeyRound className="size-4" />
					Sign in with SSO instead
				</Button>
			</div>
		);
	}

	return (
		<div className="space-y-4">
			<form onSubmit={onSubmit} className="space-y-4">
				<div className="space-y-2">
					<Label htmlFor="sso-email">Work email</Label>
					<Input
						id="sso-email"
						type="email"
						autoComplete="email"
						placeholder="you@company.com"
						required
						value={email}
						onChange={(e) => setEmail(e.target.value)}
					/>
				</div>
				<Button type="submit" className="w-full" isLoading={isLoading}>
					<KeyRound className="size-4" />
					Continue with SSO
				</Button>
			</form>
			{enforce ? (
				<p className="text-center text-xs text-muted-foreground">
					Your administrator requires signing in with SSO.
				</p>
			) : (
				<>
					<div className="relative">
						<div className="absolute inset-0 flex items-center">
							<span className="w-full border-t" />
						</div>
						<div className="relative flex justify-center text-xs uppercase">
							<span className="bg-background px-2 text-muted-foreground">
								or
							</span>
						</div>
					</div>
					<Button
						type="button"
						variant="outline"
						className="w-full"
						onClick={() => setShowPassword(true)}
					>
						Sign in with password
					</Button>
				</>
			)}
		</div>
	);
};
