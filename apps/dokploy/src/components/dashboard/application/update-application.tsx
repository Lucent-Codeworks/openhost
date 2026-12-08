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
import { RhfInput, RhfTextarea } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const schema = z.object({
	name: z.string().min(1, { message: "Name is required" }),
	description: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface Props {
	applicationId: string;
	/** Replaces the default button, e.g. with a menu item. */
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const UpdateApplication = ({
	applicationId,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const utils = api.useUtils();
	const { mutateAsync, error, isError, isPending } =
		api.application.update.useMutation();
	const { data } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const form = useForm<FormValues>({
		defaultValues: { name: "", description: "" },
		resolver: zodResolver(schema),
	});

	useEffect(() => {
		if (data && visible)
			form.reset({ name: data.name, description: data.description ?? "" });
	}, [data, visible]);

	const onSubmit = form.handleSubmit(async (values) => {
		await mutateAsync({
			applicationId,
			name: values.name,
			description: values.description || "",
		})
			.then(() => {
				notify("success", { header: "Application updated" });
				utils.application.one.invalidate({ applicationId });
				setVisible(false);
			})
			.catch(() => {
				notify("error", { header: "Error updating the application" });
			});
	});

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			) : (
				open === undefined && (
					<Button
						variant="icon"
						iconName="edit"
						ariaLabel="Edit name and description"
						onClick={() => setVisible(true)}
					/>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				header="Edit application"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Save"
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
						<RhfInput control={form.control} name="name" label="Name" />
						<RhfTextarea
							control={form.control}
							name="description"
							label="Description"
							optional
							rows={3}
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
