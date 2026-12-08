import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	STRONG_PASSWORD_MESSAGE,
	STRONG_PASSWORD_REGEX,
} from "@dokploy/server/utils/password-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const addInvitation = z
	.object({
		mode: z.enum(["invitation", "credentials"]),
		email: z
			.string()
			.trim()
			.min(1, "Email is required")
			.email({ message: "Invalid email" }),
		role: z.string().min(1, "Role is required"),
		notificationId: z.string().optional(),
		password: z.string().optional(),
		confirmPassword: z.string().optional(),
	})
	.superRefine((value, ctx) => {
		if (value.mode !== "credentials") {
			return;
		}

		if (!value.password) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Password is required",
				path: ["password"],
			});
		} else if (!STRONG_PASSWORD_REGEX.test(value.password)) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: STRONG_PASSWORD_MESSAGE,
				path: ["password"],
			});
		}

		if (!value.confirmPassword) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Confirm password is required",
				path: ["confirmPassword"],
			});
		} else if (value.confirmPassword.length < 8) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Password must be at least 8 characters",
				path: ["confirmPassword"],
			});
		}

		if (
			value.password &&
			value.confirmPassword &&
			value.password !== value.confirmPassword
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Passwords do not match",
				path: ["confirmPassword"],
			});
		}
	});

type AddInvitation = z.infer<typeof addInvitation>;

export const AddInvitation = ({
	children,
}: {
	/** The element that opens the modal; defaults to an "Add invitation" button. */
	children?: ReactNode;
} = {}) => {
	const [open, setOpen] = useState(false);
	const utils = api.useUtils();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: emailProviders } =
		api.notification.getEmailProviders.useQuery();
	const { mutateAsync: inviteMember, isPending: isInviting } =
		api.organization.inviteMember.useMutation();
	const { mutateAsync: sendInvitation } = api.user.sendInvitation.useMutation();
	const { mutateAsync: createUserWithCredentials, isPending: isCreating } =
		api.user.createUserWithCredentials.useMutation();
	const { data: customRoles } = api.customRole.all.useQuery();
	const { data: activeOrganization } = api.organization.active.useQuery();
	const [error, setError] = useState<string | null>(null);

	const form = useForm<AddInvitation>({
		defaultValues: {
			mode: "invitation",
			email: "",
			role: "member",
			notificationId: "",
			password: "",
			confirmPassword: "",
		},
		resolver: zodResolver(addInvitation),
	});

	const mode = form.watch("mode");

	useEffect(() => {
		if (!open) {
			form.reset();
			setError(null);
		}
	}, [open, form, form.reset]);

	useEffect(() => {
		if (isCloud && form.getValues("mode") === "credentials") {
			form.setValue("mode", "invitation");
		}
	}, [form, isCloud]);

	useEffect(() => {
		if (
			activeOrganization?.defaultRole &&
			activeOrganization.defaultRole !== "owner" &&
			!form.formState.dirtyFields.role
		) {
			form.setValue("role", activeOrganization.defaultRole);
		}
	}, [form, activeOrganization?.defaultRole]);

	const onSubmit = async (data: AddInvitation) => {
		setError(null);

		try {
			if (data.mode === "credentials") {
				await createUserWithCredentials({
					email: data.email.toLowerCase(),
					password: data.password!,
					role: data.role,
				});
				notify("success", { header: `Created user ${data.email}` });
				setOpen(false);
			} else {
				const result = await inviteMember({
					email: data.email.toLowerCase(),
					role: data.role,
				});

				if (!isCloud && data.notificationId) {
					await sendInvitation({
						invitationId: result!.id,
						notificationId: data.notificationId || "",
					})
						.then(() => {
							notify("success", {
								header: `Invited ${data.email} and sent the email`,
							});
						})
						.catch((error: Error) => {
							notify("warning", {
								header: "Created the invitation, but couldn't send the email",
								content: error.message,
							});
						});
				} else {
					notify("success", { header: `Invited ${data.email}` });
				}

				setOpen(false);
			}
		} catch (error) {
			setError(
				error instanceof Error ? error.message : "Failed to create user",
			);
		} finally {
			await Promise.all([
				utils.organization.allInvitations.invalidate(),
				utils.user.all.invalidate(),
			]);
		}
	};

	const submit = form.handleSubmit(onSubmit);

	const roleOptions = [
		{ value: "member", label: "Member" },
		{ value: "admin", label: "Admin" },
		...(customRoles ?? []).map((role) => ({
			value: role.role,
			label: role.role,
		})),
	];

	return (
		<>
			<Trigger onOpen={() => setOpen(true)}>
				{children ?? (
					<Button variant="primary" iconName="add-plus">
						Add invitation
					</Button>
				)}
			</Trigger>
			<Modal
				visible={open}
				onDismiss={() => setOpen(false)}
				size="medium"
				header={
					<Header
						description={
							mode === "credentials"
								? "Create a user with initial credentials."
								: "Invite a new user by email."
						}
					>
						Add invitation
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel={mode === "credentials" ? "Create user" : "Invite"}
						onPrimary={() => void submit()}
						loading={isInviting || isCreating}
					/>
				}
			>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void submit();
					}}
				>
					<SpaceBetween size="l">
						{error && (
							<Alert type="error" header="Couldn't add the user">
								{error}
							</Alert>
						)}
						{!isCloud && (
							<RhfSelect
								control={form.control}
								name="mode"
								label="Invite method"
								description="Send an invitation link, or create the user with a password they can use right away."
								options={[
									{ value: "invitation", label: "Invitation link" },
									{ value: "credentials", label: "Initial credentials" },
								]}
							/>
						)}

						<RhfInput
							control={form.control}
							name="email"
							label="Email"
							type="email"
							placeholder="email@example.com"
							description="The email address of the new user."
						/>

						<RhfSelect
							control={form.control}
							name="role"
							label="Role"
							placeholder="Choose a role"
							options={roleOptions}
							description="The role for the new user."
						/>

						{!isCloud && mode === "invitation" && (
							<RhfSelect
								control={form.control}
								name="notificationId"
								label="Email provider"
								optional
								placeholder="Choose an email provider"
								description="The email provider that sends the invitation. Without one, copy the invitation link from the list."
								options={(emailProviders ?? []).map((provider) => ({
									value: provider.notificationId,
									label: provider.name,
								}))}
								empty="No email providers"
							/>
						)}

						{!isCloud && mode === "credentials" && (
							<>
								<RhfInput
									control={form.control}
									name="password"
									label="Password"
									type="password"
									placeholder="Enter initial password"
									description="The user can sign in with this password immediately."
								/>
								<RhfInput
									control={form.control}
									name="confirmPassword"
									label="Confirm password"
									type="password"
									placeholder="Confirm initial password"
								/>
							</>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
