import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const schema = z.object({
	publishedPort: z.number().int().min(1).max(65535),
	publishMode: z.enum(["ingress", "host"]),
	targetPort: z.number().int().min(1).max(65535),
	protocol: z.enum(["tcp", "udp"]),
});

type FormValues = z.infer<typeof schema>;

interface Props {
	applicationId: string;
	portId?: string;
	/** Label of the default button. */
	children?: ReactNode;
	/** Replaces the default button, e.g. with a menu item. */
	trigger?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandlePorts = ({
	applicationId,
	portId,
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
	const utils = api.useUtils();

	const { data } = api.port.one.useQuery(
		{ portId: portId ?? "" },
		{ enabled: !!portId && visible },
	);
	const { mutateAsync, isPending, error, isError } = portId
		? api.port.update.useMutation()
		: api.port.create.useMutation();

	const form = useForm<FormValues>({
		defaultValues: {
			publishedPort: 0,
			publishMode: "ingress",
			targetPort: 0,
			protocol: "tcp",
		},
		resolver: zodResolver(schema),
	});
	const publishMode = useWatch({ control: form.control, name: "publishMode" });

	useEffect(() => {
		if (visible)
			form.reset({
				publishedPort: data?.publishedPort ?? 0,
				publishMode: data?.publishMode ?? "ingress",
				targetPort: data?.targetPort ?? 0,
				protocol: data?.protocol ?? "tcp",
			});
	}, [visible, data]);

	const onSubmit = form.handleSubmit(async (values) => {
		await mutateAsync({ applicationId, ...values, portId: portId || "" })
			.then(async () => {
				notify("success", { header: portId ? "Port updated" : "Port added" });
				await utils.application.one.invalidate({ applicationId });
				setVisible(false);
			})
			.catch(() => {
				notify("error", {
					header: portId ? "Error updating the port" : "Error adding the port",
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
						{children ?? (portId ? "Edit" : "Add port")}
					</Button>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				header={portId ? "Edit port" : "Add port"}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel={portId ? "Save" : "Add"}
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
						<ColumnLayout columns={2}>
							<RhfInput
								control={form.control}
								name="publishedPort"
								label="Published port"
								description="The port on the server."
								type="number"
								placeholder="1-65535"
							/>
							<RhfInput
								control={form.control}
								name="targetPort"
								label="Target port"
								description="The port inside the container."
								type="number"
								placeholder="1-65535"
							/>
							<RhfSelect
								control={form.control}
								name="publishMode"
								label="Publish mode"
								options={[
									{ label: "Ingress", value: "ingress" },
									{ label: "Host", value: "host" },
								]}
							/>
							<RhfSelect
								control={form.control}
								name="protocol"
								label="Protocol"
								options={[
									{ label: "TCP", value: "tcp" },
									{ label: "UDP", value: "udp" },
								]}
							/>
						</ColumnLayout>
						{publishMode === "host" && (
							<Alert type="warning" header="Host mode limitation">
								In host mode, Docker Swarm can't always replace old containers
								during a deployment. Use ingress mode, or be ready to stop and
								start the application after deploying.
							</Alert>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
