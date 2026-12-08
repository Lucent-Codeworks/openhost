import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	STRONG_PASSWORD_MESSAGE,
	STRONG_PASSWORD_REGEX,
} from "@dokploy/server/utils/password-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { RhfInput } from "~/components/kit/rhf";
import { OnboardingLayout } from "~/components/layouts/onboarding-layout";
import { pushToDataLayer } from "~/lib/analytics";
import { authClient } from "~/lib/auth-client";
import { api } from "~/utils/api";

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

export const Route = createFileRoute("/invitation")({
	validateSearch: (search: Record<string, unknown>): { token?: string } => ({
		token: typeof search.token === "string" ? search.token : undefined,
	}),
	loaderDeps: ({ search }) => ({ token: search.token }),
	loader: async ({ context, deps: { token } }) => {
		if (!token) {
			throw redirect({ to: "/" });
		}
		const invitation = await context.trpc.user.getUserByToken
			.fetch({ token })
			.catch(() => null);
		if (
			!invitation ||
			(!invitation.userAlreadyExists && invitation.isExpired)
		) {
			throw redirect({ to: "/" });
		}
		const isCloud = await context.trpc.settings.isCloud.fetch();
		return {
			token,
			isCloud,
			userAlreadyExists: invitation.userAlreadyExists,
		};
	},
	component: InvitationPage,
});

function InvitationPage() {
	return (
		<OnboardingLayout>
			<Invitation />
		</OnboardingLayout>
	);
}

const Invitation = () => {
	const { token, isCloud, userAlreadyExists } = Route.useLoaderData();
	const navigate = useNavigate();
	const follow = useFollow();
	const [error, setError] = useState<string | null>(null);
	const { data } = api.user.getUserByToken.useQuery(
		{ token },
		{ enabled: !!token },
	);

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

	useEffect(() => {
		if (data?.email) {
			form.reset({
				name: "",
				lastName: "",
				email: data.email,
				password: "",
				confirmPassword: "",
			});
		}
	}, [form, data]);

	const onSubmit = async (values: Register) => {
		setError(null);
		try {
			const { error } = await authClient.signUp.email({
				email: values.email,
				password: values.password,
				name: values.name,
				lastName: values.lastName,
				fetchOptions: {
					headers: {
						"x-dokploy-token": token,
					},
				},
			});

			if (error) {
				setError(error.message || "An error occurred");
				return;
			}

			await authClient.organization.acceptInvitation({
				invitationId: token,
			});

			notify("success", {
				header: "Account created",
				keepOnNavigate: true,
			});
			if (isCloud) {
				pushToDataLayer("sign_up", { method: "invitation" });
			}
			navigate({ to: "/dashboard/home" });
		} catch {
			setError("An error occurred while creating your account");
		}
	};

	if (userAlreadyExists) {
		return (
			<Container header={<Header variant="h1">You've been invited</Header>}>
				<SpaceBetween size="m">
					<Alert type="success" header="Valid invitation">
						You already have an account with this email. Sign in to accept the
						invitation.
					</Alert>
					<Button variant="primary" href="/" onFollow={follow}>
						Sign in
					</Button>
				</SpaceBetween>
			</Container>
		);
	}

	return (
		<Container
			header={
				<Header
					variant="h1"
					description="Create your account to accept the invitation."
				>
					You've been invited
				</Header>
			}
		>
			<form method="post" onSubmit={form.handleSubmit(onSubmit)}>
				<SpaceBetween size="m">
					{error && <Alert type="error">{error}</Alert>}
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
						autoComplete="username"
						readOnly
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
						Create account
					</Button>
				</SpaceBetween>
			</form>
		</Container>
	);
};
