import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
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
	mountId: string;
	type: MountValues["type"];
	refetch: () => void;
	serviceType: MountServiceType;
	/** Replaces the default button, e.g. with a menu item. */
	trigger?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const UpdateVolume = ({
	mountId,
	type,
	refetch,
	serviceType,
	trigger,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const { mutateAsync, isPending, error, isError, reset } =
		api.mounts.update.useMutation();
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
		reset();
	};

	const { data } = api.mounts.one.useQuery(
		{ mountId },
		{ enabled: !!mountId && visible },
	);
	const { data: diskContent, isFetching: isReadingDisk } =
		api.mounts.readFileContent.useQuery(
			{ mountId },
			{
				enabled: !!mountId && visible && type === "file",
				refetchOnWindowFocus: false,
			},
		);

	const form = useForm<MountValues>({
		defaultValues: { type, mountPath: "" } as MountValues,
		resolver: zodResolver(mountSchema),
	});

	useEffect(() => {
		if (!data || !visible) return;
		if (type === "bind")
			form.reset({
				type,
				hostPath: data.hostPath || "",
				mountPath: data.mountPath,
			});
		else if (type === "volume")
			form.reset({
				type,
				volumeName: data.volumeName || "",
				mountPath: data.mountPath,
			});
		else
			form.reset({
				type,
				content: diskContent ?? (data.content || ""),
				mountPath: serviceType === "compose" ? "/" : data.mountPath,
				filePath: data.filePath || "",
			});
	}, [data, diskContent, visible]);

	const onSubmit = form.handleSubmit(async (values) => {
		await mutateAsync({
			mountId,
			...values,
			...(values.type === "file" ? { expectedContent: diskContent } : {}),
		})
			.then(() => {
				notify("success", { header: "Mount updated" });
				refetch();
				setVisible(false);
			})
			.catch(() => notify("error", { header: "Error updating the mount" }));
	});

	return (
		<>
			{trigger ? (
				<Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>
			) : (
				open === undefined && (
					<Button
						variant="icon"
						iconName="edit"
						ariaLabel="Edit mount"
						onClick={() => setVisible(true)}
					/>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="large"
				header="Edit mount"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Save"
						onPrimary={onSubmit}
						loading={isPending}
						disabled={isReadingDisk}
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
						{type === "file" && (
							<Alert type="warning">
								Saving recreates the file in the container.
							</Alert>
						)}
						<MountFields
							control={form.control}
							type={type}
							serviceType={serviceType}
							editing
							disabled={isReadingDisk}
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
