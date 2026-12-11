import Button from "@cloudscape-design/components/button";
import Form from "@cloudscape-design/components/form";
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
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";

const schema = z.object({
	serverIp: z.string(),
});

type Schema = z.infer<typeof schema>;

interface Props {
	children?: ReactNode;
	serverId?: string;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const UpdateServerIp = ({ children, open, onOpenChange }: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};

	const { data, refetch } = api.settings.getWebServerSettings.useQuery();
	const { data: ip } = api.server.publicIp.useQuery();
	const { mutateAsync, isPending, error, isError } =
		api.settings.updateServerIp.useMutation();

	const form = useForm<Schema>({
		defaultValues: { serverIp: data?.serverIp || "" },
		resolver: zodResolver(schema),
	});

	useEffect(() => {
		if (data) form.reset({ serverIp: data.serverIp || "" });
	}, [form, data]);

	const onSubmit = form.handleSubmit(async (values) => {
		try {
			await mutateAsync({ serverIp: values.serverIp });
			notify("success", { header: "Server IP updated" });
			await refetch();
			setVisible(false);
		} catch {
			notify("error", { header: "Couldn't update the server IP" });
		}
	});

	return (
		<>
			{children && (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				header="Update server IP"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Update"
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
					<Form>
						<SpaceBetween size="m">
							{isError && (
								<AlertBlock type="error">{error?.message}</AlertBlock>
							)}
							<RhfInput
								control={form.control}
								name="serverIp"
								label="Server IP"
								description="The public IP other services use to reach this server."
								secondaryControl={
									<Button
										formAction="none"
										iconName="refresh"
										disabled={!ip}
										ariaLabel="Use current public IP"
										onClick={() => ip && form.setValue("serverIp", ip)}
									>
										Use current IP
									</Button>
								}
							/>
						</SpaceBetween>
					</Form>
				</form>
			</Modal>
		</>
	);
};
