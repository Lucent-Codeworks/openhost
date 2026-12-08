import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const schema = z.object({
	username: z.string().min(1, "Username is required"),
	password: z.string().min(1, "Password is required"),
});

type FormValues = z.infer<typeof schema>;

interface Props {
	applicationId: string;
	securityId?: string;
	/** Label of the default button. */
	children?: ReactNode;
	/** Replaces the default button, e.g. with a menu item. */
	trigger?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleSecurity = ({
	applicationId,
	securityId,
	children,
	trigger,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};

	const { data, refetch } = api.security.one.useQuery(
		{ securityId: securityId ?? "" },
		{ enabled: !!securityId && visible },
	);
	const { mutateAsync, isPending, error, isError } = securityId
		? api.security.update.useMutation()
		: api.security.create.useMutation();

	const form = useForm<FormValues>({
		defaultValues: { username: "", password: "" },
		resolver: zodResolver(schema),
	});

	useEffect(() => {
		if (visible)
			form.reset({
				username: data?.username || "",
				password: data?.password || "",
			});
	}, [visible, data]);

	const onSubmit = form.handleSubmit(async (values) => {
		await mutateAsync({
			applicationId,
			...values,
			securityId: securityId || "",
		})
			.then(async () => {
				notify("success", {
					header: securityId ? "Basic auth updated" : "Basic auth added",
				});
				await utils.application.one.invalidate({ applicationId });
				await utils.application.readTraefikConfig.invalidate({ applicationId });
				if (securityId) await refetch();
				setVisible(false);
			})
			.catch(() => {
				notify("error", {
					header: securityId
						? "Error updating basic auth"
						: "Error adding basic auth",
				});
			});
	});

	return (
		<>
			{trigger ? (
				<Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>
			) : (
				open === undefined && (
					<Button onClick={() => setVisible(true)}>
						{children ?? (securityId ? "Edit" : "Add basic auth")}
					</Button>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				header={securityId ? "Edit basic auth" : "Add basic auth"}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel={securityId ? "Save" : "Add"}
						onPrimary={onSubmit}
						loading={isPending}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						onSubmit();
					}}
				>
					<SpaceBetween size="m">
						{isError && <Alert type="error">{error?.message}</Alert>}
						<RhfInput control={form.control} name="username" label="Username" />
						<RhfInput
							control={form.control}
							name="password"
							label="Password"
							type="password"
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
