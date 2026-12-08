import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useFollow } from "~/components/console/use-follow";
import { RhfInput } from "~/components/kit/rhf";
import { OnboardingLayout } from "~/components/layouts/onboarding-layout";
import { authClient } from "~/lib/auth-client";

const schema = z.object({
	email: z
		.string()
		.trim()
		.min(1, { message: "Email is required" })
		.max(255, { message: "Email must be at most 255 characters" })
		.email({ message: "Email must be a valid email" }),
});

type FormValues = z.infer<typeof schema>;

export const Route = createFileRoute("/send-reset-password")({
	beforeLoad: async ({ context }) => {
		if (!(await context.trpc.settings.isCloud.fetch())) {
			throw redirect({ to: "/" });
		}
	},
	component: SendResetPasswordPage,
});

function SendResetPasswordPage() {
	return (
		<OnboardingLayout>
			<SendResetPassword />
		</OnboardingLayout>
	);
}

function SendResetPassword() {
	const follow = useFollow();
	const [error, setError] = useState<string | null>(null);
	const [sentTo, setSentTo] = useState<string | null>(null);
	const form = useForm<FormValues>({
		defaultValues: { email: "" },
		resolver: zodResolver(schema),
	});

	const onSubmit = async (values: FormValues) => {
		setError(null);
		const { error } = await authClient.requestPasswordReset({
			email: values.email,
			redirectTo: "/reset-password",
		});
		if (error) {
			setError(error.message || "An error occurred");
			return;
		}
		setSentTo(values.email);
		form.reset();
	};

	return (
		<Container
			header={
				<Header
					variant="h1"
					description="Enter your email and we'll send you a link to reset your password."
				>
					Reset password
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
					{sentTo && (
						<Alert type="success">
							If an account exists for {sentTo}, a reset link is on its way.
						</Alert>
					)}
					<RhfInput
						control={form.control}
						name="email"
						label="Email"
						type="email"
						placeholder="you@example.com"
					/>
					<Button
						variant="primary"
						formAction="submit"
						loading={form.formState.isSubmitting}
					>
						Send reset link
					</Button>
				</SpaceBetween>
			</form>
		</Container>
	);
}
