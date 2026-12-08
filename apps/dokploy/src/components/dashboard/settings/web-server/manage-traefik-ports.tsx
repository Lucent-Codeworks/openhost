import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { AlertBlock } from "~/components/shared/alert-block";
import { useHealthCheckAfterMutation } from "~/hooks/use-health-check-after-mutation";
import { api } from "~/utils/api";

interface Props {
	children?: ReactNode;
	serverId?: string;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

const PROTOCOLS = ["tcp", "udp", "sctp"] as const;
const protocolOptions = PROTOCOLS.map((p) => ({ label: p, value: p }));

const PortSchema = z.object({
	targetPort: z.number().min(1, "Target port is required"),
	publishedPort: z.number().min(1, "Published port is required"),
	protocol: z.enum(PROTOCOLS),
});

const TraefikPortsSchema = z.object({
	ports: z.array(PortSchema),
});

type TraefikPortsForm = z.infer<typeof TraefikPortsSchema>;

const toNumber = (value: string) => (value === "" ? 0 : Number(value));

export const ManageTraefikPorts = ({
	children,
	serverId,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};

	const form = useForm<TraefikPortsForm>({
		resolver: zodResolver(TraefikPortsSchema),
		defaultValues: { ports: [] },
	});
	const { fields, append, remove } = useFieldArray({
		control: form.control,
		name: "ports",
	});

	const { data: currentPorts, refetch: refetchPorts } =
		api.settings.getTraefikPorts.useQuery({ serverId });
	const { mutateAsync: updatePorts, isPending } =
		api.settings.updateTraefikPorts.useMutation();

	const { execute: executeWithHealthCheck, isExecuting } =
		useHealthCheckAfterMutation({
			initialDelay: 5000,
			successMessage: "Ports updated successfully",
			onSuccess: () => {
				refetchPorts();
				setVisible(false);
			},
		});

	useEffect(() => {
		if (currentPorts) {
			form.reset({
				ports: currentPorts.map((port) => ({
					...port,
					protocol: port.protocol as (typeof PROTOCOLS)[number],
				})),
			});
		}
	}, [currentPorts, form]);

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await executeWithHealthCheck(() =>
				updatePorts({ serverId, additionalPorts: data.ports }),
			);
			setVisible(false);
		} catch (error) {
			notify("error", {
				header: "Couldn't update Traefik ports",
				content: (error as Error).message,
			});
		}
	});

	const errors = form.formState.errors.ports;

	return (
		<>
			{children && (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="large"
				header="Additional port mappings"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Save"
						onPrimary={onSubmit}
						loading={isPending || isExecuting}
					/>
				}
			>
				<SpaceBetween size="l">
					<AttributeEditor
						items={fields}
						addButtonText="Add mapping"
						removeButtonText="Remove"
						onAddButtonClick={() =>
							append({ targetPort: 0, publishedPort: 0, protocol: "tcp" })
						}
						onRemoveButtonClick={({ detail }) => remove(detail.itemIndex)}
						empty="No port mappings configured."
						additionalInfo="Target port is the port your container listens on; published port is the port on the host that maps to it."
						definition={[
							{
								label: "Target port",
								errorText: (_item, i) => errors?.[i]?.targetPort?.message,
								control: (_item, i) => (
									<Controller
										control={form.control}
										name={`ports.${i}.targetPort`}
										render={({ field }) => (
											<Input
												type="number"
												placeholder="8080"
												value={field.value ? String(field.value) : ""}
												onChange={({ detail }) =>
													field.onChange(toNumber(detail.value))
												}
											/>
										)}
									/>
								),
							},
							{
								label: "Published port",
								errorText: (_item, i) => errors?.[i]?.publishedPort?.message,
								control: (_item, i) => (
									<Controller
										control={form.control}
										name={`ports.${i}.publishedPort`}
										render={({ field }) => (
											<Input
												type="number"
												placeholder="80"
												value={field.value ? String(field.value) : ""}
												onChange={({ detail }) =>
													field.onChange(toNumber(detail.value))
												}
											/>
										)}
									/>
								),
							},
							{
								label: "Protocol",
								control: (_item, i) => (
									<Controller
										control={form.control}
										name={`ports.${i}.protocol`}
										render={({ field }) => (
											<Select
												selectedOption={
													protocolOptions.find(
														(o) => o.value === field.value,
													) ?? null
												}
												onChange={({ detail }) =>
													field.onChange(detail.selectedOption.value)
												}
												options={protocolOptions}
											/>
										)}
									/>
								),
							},
						]}
					/>
					<AlertBlock type="warning">
						Saving recreates the Traefik container from scratch, which may
						briefly interrupt your applications.
					</AlertBlock>
				</SpaceBetween>
			</Modal>
		</>
	);
};

export default ManageTraefikPorts;
