import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	STRONG_PASSWORD_MESSAGE,
	STRONG_PASSWORD_REGEX,
} from "@dokploy/server/utils/password-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { RhfInput } from "~/components/kit/rhf";
import { OnboardingLayout } from "~/components/layouts/onboarding-layout";
import { authClient } from "~/lib/auth-client";

const schema = z
	.object({
		password: z
			.string()
			.min(1, {
				message: "Password is required",
			})
			.regex(STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE),
		confirmPassword: z
			.string()
			.min(1, {
				message: "Password is required",
			})
			.min(8, {
				message: "Password must be at least 8 characters",
			}),
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: "Passwords do not match",
		path: ["confirmPassword"],
	});

type FormValues = z.infer<typeof schema>;

export const Route = createFileRoute("/reset-password")({
	validateSearch: (search: Record<string, unknown>): { token?: string } => ({
		token: typeof search.token === "string" ? search.token : undefined,
	}),
	beforeLoad: async ({ context, search }) => {
		if (!(await context.trpc.settings.isCloud.fetch())) {
			throw redirect({ to: "/" });
		}
		if (!search.token) {
			throw redirect({ to: "/" });
		}
	},
	component: ResetPasswordPage,
});

function ResetPasswordPage() {
	return (
		<OnboardingLayout>
			<ResetPassword />
		</OnboardingLayout>
	);
}

function ResetPassword() {
	const { token } = Route.useSearch();
	const follow = useFollow();
	const [error, setError] = useState<string | null>(null);
	const navigate = useNavigate();
	const form = useForm<FormValues>({
		defaultValues: { password: "", confirmPassword: "" },
		resolver: zodResolver(schema),
	});

	const onSubmit = async (values: FormValues) => {
		setError(null);
		const { error } = await authClient.resetPassword({
			newPassword: values.password,
			token: token ?? "",
		});
		if (error) {
			setError(error.message || "An error occurred");
			return;
		}
		notify("success", {
			header: "Password reset. Sign in with your new password.",
			keepOnNavigate: true,
		});
		navigate({ to: "/" });
	};

	return (
		<Container
			header={
				<Header
					variant="h1"
					description="Choose a new password for your account."
				>
					Set a new password
				</Header>
			}
			footer={
				<Link href="/" onFollow={follow}>
					Back to sign in
				</Link>
			}
		>
			<form method="post" onSubmit={form.handleSubmit(onSubmit)}>
				<SpaceBetween size="m">
					{error && <Alert type="error">{error}</Alert>}
					<RhfInput
						control={form.control}
						name="password"
						label="New password"
						type="password"
						autoComplete="new-password"
					/>
					<RhfInput
						control={form.control}
						name="confirmPassword"
						label="Confirm password"
						type="password"
						autoComplete="new-password"
					/>
					<Button
						variant="primary"
						formAction="submit"
						loading={form.formState.isSubmitting}
					>
						Reset password
					</Button>
				</SpaceBetween>
			</form>
		</Container>
	);
}
