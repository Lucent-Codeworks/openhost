import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tiles from "@cloudscape-design/components/tiles";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";
import {
	MountFields,
	type MountServiceType,
	type MountValues,
	mountSchema,
} from "./mount-fields";

interface Props {
	serviceId: string;
	serviceType: MountServiceType;
	refetch: () => void;
	/** Label of the default button. */
	children?: ReactNode;
	/** Replaces the default button, e.g. with a menu item. */
	trigger?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const AddVolumes = ({
	serviceId,
	serviceType,
	refetch,
	children,
	trigger,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const { mutateAsync, isPending, error, isError } =
		api.mounts.create.useMutation();
	const isCompose = serviceType === "compose";
	const defaults = (
		isCompose
			? { type: "file", filePath: "", content: "", mountPath: "/" }
			: { type: "bind", hostPath: "", mountPath: "" }
	) as MountValues;

	const form = useForm<MountValues>({
		defaultValues: defaults,
		resolver: zodResolver(mountSchema),
	});
	const type = useWatch({ control: form.control, name: "type" });

	useEffect(() => {
		if (visible) form.reset(defaults);
	}, [visible]);

	const onSubmit = form.handleSubmit(async (values) => {
		await mutateAsync({ serviceId, serviceType, ...values })
			.then(() => {
				notify("success", { header: "Mount added" });
				refetch();
				setVisible(false);
			})
			.catch(() => notify("error", { header: "Error adding the mount" }));
	});

	const tiles = [
		...(isCompose
			? []
			: [
					{
						value: "bind",
						label: "Bind mount",
						description: "A folder from the server.",
					},
					{
						value: "volume",
						label: "Volume",
						description: "Storage managed by Docker.",
					},
				]),
		{
			value: "file",
			label: "File",
			description: "A file whose content you write here.",
		},
	];

	return (
		<>
			{trigger ? (
				<Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>
			) : (
				open === undefined && (
					<Button onClick={() => setVisible(true)}>
						{children ?? "Add mount"}
					</Button>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="large"
				header="Add mount"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Add"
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
						<Controller
							control={form.control}
							name="type"
							render={({ field }) => (
								<FormField label="Mount type" stretch>
									<Tiles
										value={field.value}
										onChange={({ detail }) => {
											form.reset({
												...defaults,
												type: detail.value,
											} as MountValues);
										}}
										items={tiles}
										columns={tiles.length}
									/>
								</FormField>
							)}
						/>
						{type === "bind" && (
							<Alert type="warning" header="Bind mounts on a cluster">
								The host path must exist on every node that can run this
								service, or deployments fail. Use a volume if you run a cluster.
							</Alert>
						)}
						<MountFields
							control={form.control}
							type={type}
							serviceType={serviceType}
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
