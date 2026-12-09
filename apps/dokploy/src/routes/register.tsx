import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	STRONG_PASSWORD_MESSAGE,
	STRONG_PASSWORD_REGEX,
} from "@dokploy/server/utils/password-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { RhfInput } from "~/components/kit/rhf";
import { OnboardingLayout } from "~/components/layouts/onboarding-layout";
import { pushToDataLayer } from "~/lib/analytics";
import { authClient } from "~/lib/auth-client";

const registerSchema = z
	.object({
		name: z.string().min(1, {
			message: "First name is required",
		}),
		lastName: z.string().min(1, {
			message: "Last name is required",
		}),
		email: z
			.string()
			.trim()
			.min(1, {
				message: "Email is required",
			})
			.email({
				message: "Email must be a valid email",
			}),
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
			.refine(
				(confirmPassword) =>
					confirmPassword === "" || confirmPassword.length >= 8,
				{
					message: "Password must be at least 8 characters",
				},
			),
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: "Passwords do not match",
		path: ["confirmPassword"],
	});

type Register = z.infer<typeof registerSchema>;

export const Route = createFileRoute("/register")({
	beforeLoad: async ({ context }) => {
		const isCloud = await context.trpc.settings.isCloud.fetch();
		if (isCloud) {
			const session = await context.trpc.user.session.fetch().catch(() => null);
			if (session) {
				throw redirect({ to: "/dashboard/home" });
			}
		} else if (await context.trpc.settings.isAdminPresent.fetch()) {
			throw redirect({ to: "/" });
		}
		return { isCloud };
	},
	loader: ({ context }) => {
		return { isCloud: context.isCloud };
	},
	component: RegisterPage,
});

function RegisterPage() {
	return (
		<OnboardingLayout>
			<Register />
		</OnboardingLayout>
	);
}

const Register = () => {
	const { isCloud } = Route.useLoaderData();
	const navigate = useNavigate();
	const follow = useFollow();
	const queryClient = useQueryClient();
	const [error, setError] = useState<string | null>(null);
	const [registered, setRegistered] = useState(false);

	const form = useForm<Register>({
		defaultValues: {
			name: "",
			lastName: "",
			email: "",
			password: "",
			confirmPassword: "",
		},
		resolver: zodResolver(registerSchema),
	});

	const onSubmit = async (values: Register) => {
		setError(null);
		const { error } = await authClient.signUp.email({
			email: values.email,
			password: values.password,
			name: values.name,
			lastName: values.lastName,
		});

		if (error) {
			setError(error.message || "An error occurred");
			return;
		}
		form.reset();
		if (!isCloud) {
			notify("success", {
				header: "Administrator account created",
				keepOnNavigate: true,
			});
			await queryClient.invalidateQueries({ refetchType: "none" });
			navigate({ to: "/" });
		} else {
			pushToDataLayer("sign_up", { method: "email" });
			setRegistered(true);
		}
	};

	return (
		<Container
			header={
				<Header
					variant="h1"
					description={
						isCloud
							? "Deploy apps to a server you own. Setup takes about 5 minutes."
							: "Create the administrator account for this server."
					}
				>
					{isCloud ? "Create your account" : "Set up the server"}
				</Header>
			}
			footer={
				isCloud ? (
					<Box>
						Already have an account?{" "}
						<Link href="/" onFollow={follow}>
							Sign in
						</Link>
					</Box>
				) : undefined
			}
		>
			<form method="post" onSubmit={form.handleSubmit(onSubmit)}>
				<SpaceBetween size="m">
					{error && <Alert type="error">{error}</Alert>}
					{registered && (
						<Alert type="success">
							Registered. Check your inbox (or spam folder) to confirm your
							account.
						</Alert>
					)}
					<ColumnLayout columns={2}>
						<RhfInput
							control={form.control}
							name="name"
							label="First name"
							autoComplete="given-name"
						/>
						<RhfInput
							control={form.control}
							name="lastName"
							label="Last name"
							autoComplete="family-name"
						/>
					</ColumnLayout>
					<RhfInput
						control={form.control}
						name="email"
						label="Email"
						type="email"
						placeholder="you@example.com"
					/>
					<RhfInput
						control={form.control}
						name="password"
						label="Password"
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
						{isCloud ? "Create account" : "Create administrator"}
					</Button>
				</SpaceBetween>
			</form>
		</Container>
	);
};
