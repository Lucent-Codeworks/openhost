import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect, RhfToggle } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

// Only bridge and overlay can be created: "host"/"none" are Docker
// singletons and macvlan/ipvlan need driver options we don't expose.
const networkDriverEnum = ["bridge", "overlay"] as const;

const ipamConfigEntrySchema = z.object({
	subnet: z.string().optional(),
	ipRange: z.string().optional(),
	gateway: z.string().optional(),
});

const networkFormSchema = z
	.object({
		name: z.string().min(1, "Name is required"),
		driver: z.enum(networkDriverEnum),
		internal: z.boolean(),
		attachable: z.boolean(),
		enableIPv4: z.boolean(),
		enableIPv6: z.boolean(),
		mtu: z
			.string()
			.refine(
				(value) =>
					value === "" ||
					(/^\d+$/.test(value) && +value >= 68 && +value <= 65535),
				{ message: "MTU must be a number between 68 and 65535" },
			),
		ipamDriver: z.string().optional(),
		ipamConfig: z.array(ipamConfigEntrySchema),
	})
	.superRefine((input, ctx) => {
		if (!input.enableIPv4 && !input.enableIPv6) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["enableIPv4"],
				message: "IPv4 or IPv6 must be enabled",
			});
		}
		for (const [index, entry] of input.ipamConfig.entries()) {
			if (!entry.subnet && (entry.gateway || entry.ipRange)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["ipamConfig", index, "subnet"],
					message: "Gateway and IP range require a subnet",
				});
			}
		}
	});

type NetworkFormValues = z.infer<typeof networkFormSchema>;
type IpamEntry = NetworkFormValues["ipamConfig"][number];

const defaultValues: NetworkFormValues = {
	name: "",
	driver: "bridge",
	internal: false,
	attachable: false,
	enableIPv4: true,
	enableIPv6: false,
	mtu: "",
	ipamDriver: "",
	ipamConfig: [],
};

interface HandleNetworkProps {
	/** Target server; undefined creates on the local server. */
	serverId?: string;
	children?: ReactNode;
}

// Docker networks are immutable, so this only creates them; changing a
// network means deleting and recreating it.
export const HandleNetwork = ({ serverId, children }: HandleNetworkProps) => {
	const [visible, setVisible] = useState(false);
	const utils = api.useUtils();
	const { mutateAsync, isPending } = api.network.create.useMutation();

	const form = useForm<NetworkFormValues>({
		resolver: zodResolver(networkFormSchema),
		defaultValues,
	});

	const close = () => {
		setVisible(false);
		form.reset(defaultValues);
	};

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await mutateAsync({
				name: data.name,
				driver: data.driver,
				serverId,
				internal: data.internal,
				attachable: data.attachable,
				enableIPv4: data.enableIPv4,
				enableIPv6: data.enableIPv6,
				mtu: data.mtu ? Number(data.mtu) : undefined,
				ipam: {
					driver: data.ipamDriver || undefined,
					config: data.ipamConfig,
				},
			});
			notify("success", { header: `Network ${data.name} created` });
			await utils.network.all.invalidate();
			close();
		} catch (error) {
			notify("error", {
				header: "Couldn't create the network",
				content: error instanceof Error ? error.message : "Unknown error",
			});
		}
	});

	return (
		<>
			<Trigger onOpen={() => setVisible(true)}>
				{children ?? <Button variant="primary">Add network</Button>}
			</Trigger>
			<Modal
				visible={visible}
				onDismiss={close}
				size="large"
				header={
					<Header description="Networks can't be changed later: to change one, delete it and create it again.">
						Add network
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={close}
						primaryLabel="Create network"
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
					<SpaceBetween size="l">
						<ColumnLayout columns={3}>
							<RhfInput
								control={form.control}
								name="name"
								label="Name"
								placeholder="my-network"
							/>
							<RhfSelect
								control={form.control}
								name="driver"
								label="Driver"
								description="bridge for one server, overlay for Swarm services."
								options={networkDriverEnum.map((d) => ({ value: d, label: d }))}
							/>
							<RhfInput
								control={form.control}
								name="mtu"
								label="MTU"
								description="Leave empty for Docker's default."
								placeholder="1500"
								optional
							/>
						</ColumnLayout>
						<ColumnLayout columns={2}>
							<RhfToggle
								control={form.control}
								name="internal"
								label="Internal"
								description="Containers on this network can't reach external networks."
							/>
							<RhfToggle
								control={form.control}
								name="attachable"
								label="Attachable"
								description="Lets standalone containers attach. Overlay networks only."
							/>
							<RhfToggle
								control={form.control}
								name="enableIPv4"
								label="IPv4"
								description="Enable IPv4 addressing."
							/>
							<RhfToggle
								control={form.control}
								name="enableIPv6"
								label="IPv6"
								description="Enable IPv6 addressing."
							/>
						</ColumnLayout>
						<Container
							header={
								<Header
									variant="h3"
									description="IP address management for this network."
								>
									IPAM
								</Header>
							}
						>
							<SpaceBetween size="m">
								<RhfInput
									control={form.control}
									name="ipamDriver"
									label="Driver"
									placeholder="default"
									optional
								/>
								<Controller
									control={form.control}
									name="ipamConfig"
									render={({ field, fieldState }) => {
										const update = (
											index: number,
											key: keyof IpamEntry,
											value: string,
										) =>
											field.onChange(
												field.value.map((entry, i) =>
													i === index ? { ...entry, [key]: value } : entry,
												),
											);
										const errors = (
											fieldState.error as unknown as
												| { subnet?: { message?: string } }[]
												| undefined
										)?.map?.((e) => e?.subnet?.message);
										return (
											<AttributeEditor
												items={field.value}
												addButtonText="Add IPAM config"
												removeButtonText="Remove"
												empty="No IPAM config. Docker picks a subnet."
												onAddButtonClick={() =>
													field.onChange([
														...field.value,
														{ subnet: "", ipRange: "", gateway: "" },
													])
												}
												onRemoveButtonClick={({ detail }) =>
													field.onChange(
														field.value.filter(
															(_, i) => i !== detail.itemIndex,
														),
													)
												}
												definition={[
													{
														label: "Subnet",
														errorText: (_, index) => errors?.[index],
														control: (item, index) => (
															<Input
																value={item.subnet ?? ""}
																placeholder="172.20.0.0/16"
																onChange={({ detail }) =>
																	update(index, "subnet", detail.value)
																}
															/>
														),
													},
													{
														label: "IP range",
														control: (item, index) => (
															<Input
																value={item.ipRange ?? ""}
																onChange={({ detail }) =>
																	update(index, "ipRange", detail.value)
																}
															/>
														),
													},
													{
														label: "Gateway",
														control: (item, index) => (
															<Input
																value={item.gateway ?? ""}
																onChange={({ detail }) =>
																	update(index, "gateway", detail.value)
																}
															/>
														),
													},
												]}
											/>
										);
									}}
								/>
							</SpaceBetween>
						</Container>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
