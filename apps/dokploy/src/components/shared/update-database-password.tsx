import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";

const DATABASE_PASSWORD_REGEX = /^[a-zA-Z0-9@#%^&*()_+\-=[\]{}|;:,.<>?~`]*$/;

const updatePasswordSchema = z
	.object({
		password: z
			.string()
			.min(1, "Password is required")
			.regex(DATABASE_PASSWORD_REGEX, {
				message:
					"Password contains invalid characters. Please avoid: $ ! ' \" \\ / and space characters",
			}),
		confirmPassword: z.string().min(1, "Please confirm the password"),
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: "Passwords do not match",
		path: ["confirmPassword"],
	});

type UpdatePassword = z.infer<typeof updatePasswordSchema>;

interface Props {
	label?: string;
	onUpdatePassword: (newPassword: string) => Promise<void>;
}

export const UpdateDatabasePassword = ({
	label = "Password",
	onUpdatePassword,
}: Props) => {
	const [isOpen, setIsOpen] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [isPending, setIsPending] = useState(false);

	const form = useForm<UpdatePassword>({
		defaultValues: { password: "", confirmPassword: "" },
		resolver: zodResolver(updatePasswordSchema),
	});

	const onSubmit = async (formData: UpdatePassword) => {
		setIsPending(true);
		setError(null);
		try {
			await onUpdatePassword(formData.password);
			form.reset();
			setIsOpen(false);
		} catch (e) {
			const raw = e instanceof Error ? e.message : "Error updating password";
			if (/No running container found/i.test(raw)) {
				setError(
					"The database container isn't running. Start the service before changing the password.",
				);
			} else {
				setError(raw);
			}
		} finally {
			setIsPending(false);
		}
	};
	const setOpen = (open: boolean) => {
		setIsOpen(open);
		if (!open) {
			form.reset();
			setError(null);
		}
	};
	const submit = form.handleSubmit(onSubmit);
	const lower = label.toLowerCase();

	return (
		<>
			<Button
				iconName="edit"
				variant="icon"
				ariaLabel={`Change ${lower}`}
				onClick={() => setOpen(true)}
			/>
			<Modal
				visible={isOpen}
				onDismiss={() => setOpen(false)}
				header={`Change ${lower}`}
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel={`Change ${lower}`}
						onPrimary={() => void submit()}
						loading={isPending}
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
							<Alert type="error" header={`Couldn't change the ${lower}`}>
								{error}
							</Alert>
						)}
						<Alert type="warning">
							This changes the {lower} in the running database container and in
							openhost. The container must be running.
						</Alert>
						<RhfInput
							control={form.control}
							name="password"
							type="password"
							label={`New ${lower}`}
							placeholder={`Enter the new ${lower}`}
						/>
						<RhfInput
							control={form.control}
							name="confirmPassword"
							type="password"
							label={`Confirm ${lower}`}
							placeholder={`Enter the new ${lower} again`}
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
