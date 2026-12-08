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

const schema = z.object({
	name: z.string().min(1, { message: "Name is required" }),
	description: z.string().optional(),
});

type Values = z.infer<typeof schema>;

export interface EditServiceModalProps {
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

/** Name and description of a service, shared by every service type. */
export const EditServiceModal = ({
	label,
	service,
	save,
	children,
	open,
	onOpenChange,
}: EditServiceModalProps & {
	/** The service type as shown in copy, e.g. "PostgreSQL". */
	label: string;
	service?: { name: string; description?: string | null };
	save: (values: { name: string; description: string }) => Promise<unknown>;
}) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [error, setError] = useState<string | null>(null);

	const form = useForm<Values>({
		defaultValues: { name: "", description: "" },
		resolver: zodResolver(schema),
	});

	useEffect(() => {
		if (visible && service) {
			form.reset({
				name: service.name,
				description: service.description ?? "",
			});
			setError(null);
		}
	}, [visible, service, form]);

	const submit = form.handleSubmit(async (values) => {
		setError(null);
		try {
			await save({ name: values.name, description: values.description || "" });
			notify("success", { header: `Updated ${values.name}` });
			setVisible(false);
		} catch (e) {
			setError(e instanceof Error ? e.message : `Couldn't update the ${label}`);
		}
	});

	const showTrigger = children !== undefined || open === undefined;

	return (
		<>
			{showTrigger && (
				<Trigger onOpen={() => setVisible(true)}>
					{children ?? (
						<Button iconName="edit" ariaLabel={`Edit ${label}`}>
							Edit
						</Button>
					)}
				</Trigger>
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				header={`Edit ${label}`}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Save changes"
						onPrimary={() => void submit()}
						loading={form.formState.isSubmitting}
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
							<Alert type="error" header={`Couldn't update the ${label}`}>
								{error}
							</Alert>
						)}
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="Vandelay Industries"
						/>
						<RhfTextarea
							control={form.control}
							name="description"
							label="Description"
							optional
							rows={3}
							placeholder="What this service is for"
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
