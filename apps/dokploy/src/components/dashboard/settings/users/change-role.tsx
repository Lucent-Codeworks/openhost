import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfSelect } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const changeRoleSchema = z.object({
	role: z.string().min(1),
});

type ChangeRoleSchema = z.infer<typeof changeRoleSchema>;

interface Props {
	memberId: string;
	currentRole: string;
	userEmail: string;
	/** Controlled mode, for opening from a ButtonDropdown item. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** The element that opens the modal; defaults to a "Change role" button. */
	children?: ReactNode;
}

export const ChangeRole = ({
	memberId,
	currentRole,
	userEmail,
	open,
	onOpenChange,
	children,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const utils = api.useUtils();

	const { data: customRoles } = api.customRole.all.useQuery(undefined, {
		enabled: isOpen,
	});

	const { mutateAsync, isError, error, isPending } =
		api.organization.updateMemberRole.useMutation();

	const form = useForm<ChangeRoleSchema>({
		defaultValues: {
			role: currentRole,
		},
		resolver: zodResolver(changeRoleSchema),
	});

	useEffect(() => {
		if (isOpen) {
			form.reset({
				role: currentRole,
			});
		}
	}, [form, currentRole, isOpen]);

	const onSubmit = async (data: ChangeRoleSchema) => {
		await mutateAsync({
			memberId,
			role: data.role,
		})
			.then(async () => {
				notify("success", { header: `Updated the role for ${userEmail}` });
				await utils.user.all.invalidate();
				setIsOpen(false);
			})
			.catch(() => {
				// The mutation error is shown in the modal.
			});
	};

	const submit = form.handleSubmit(onSubmit);
	const hasCustomRoles = !!customRoles && customRoles.length > 0;

	const options = [
		{
			value: "admin",
			label: "Admin",
			description: "Can manage users and settings.",
		},
		{
			value: "member",
			label: "Member",
			description: "Limited permissions that you can customize.",
		},
		...(customRoles ?? []).map((customRole) => ({
			value: customRole.role,
			label: customRole.role,
			description: "Permissions defined by your organization.",
		})),
	];

	return (
		<>
			{open === undefined && (
				<Trigger onOpen={() => setIsOpen(true)}>
					{children ?? <Button>Change role</Button>}
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				header={
					<Header
						description={
							<>
								Change the role for <b>{userEmail}</b>.
							</>
						}
					>
						Change role
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel="Update role"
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
						{isError && (
							<Alert type="error" header="Couldn't update the role">
								{error?.message}
							</Alert>
						)}
						<RhfSelect
							control={form.control}
							name="role"
							label="Role"
							placeholder="Choose a role"
							options={options}
							filtering={hasCustomRoles}
							constraintText="The owner role can't be transferred here."
						/>
						<Box variant="small" color="text-body-secondary">
							Admins can manage users and settings. Members have limited
							permissions that you can customize.
							{hasCustomRoles &&
								" Custom roles have permissions defined by your organization."}
						</Box>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
