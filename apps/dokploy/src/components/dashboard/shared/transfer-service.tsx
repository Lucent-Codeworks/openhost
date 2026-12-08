import type { ServiceType } from "@dokploy/server/db/schema";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfCheckbox, RhfSelect } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { DrawerLogs } from "~/components/shared/drawer-logs";
import { api } from "~/utils/api";
import { type LogLine, parseLogs } from "../docker/logs/utils";

const LOCAL_SERVER = "dokploy";

const transferSchema = z.object({
	targetServerId: z.string().min(1, { message: "Select a target server" }),
	removeSourceData: z.boolean(),
});

type TransferForm = z.infer<typeof transferSchema>;

interface Props {
	id: string;
	type: ServiceType;
	serverId?: string | null;
	/** Replaces the default button, e.g. with a menu item. */
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const TransferService = ({
	id,
	type,
	serverId,
	children,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: servers } = api.server.withSSHKey.useQuery();
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [isDrawerOpen, setIsDrawerOpen] = useState(false);
	const [isTransferring, setIsTransferring] = useState(false);
	const [logs, setLogs] = useState<LogLine[]>([]);
	const [request, setRequest] = useState<{
		targetServerId: string | null;
		removeSourceData: boolean;
	} | null>(null);

	const targets = [
		...(!isCloud && serverId
			? [{ serverId: LOCAL_SERVER, name: "openhost server" }]
			: []),
		...(servers ?? []).filter((server) => server.serverId !== serverId),
	];

	const form = useForm<TransferForm>({
		defaultValues: { targetServerId: "", removeSourceData: false },
		resolver: zodResolver(transferSchema),
	});

	api.transfer.start.useSubscription(
		{
			serviceType: type,
			serviceId: id,
			targetServerId: request?.targetServerId ?? null,
			removeSourceData: request?.removeSourceData ?? false,
		},
		{
			enabled: isTransferring && request !== null,
			onData(line) {
				setLogs((prev) => [...prev, ...parseLogs(line)]);
				if (line.startsWith("Transfer completed")) {
					setIsTransferring(false);
					notify("success", { header: "Service transferred" });
					utils.invalidate();
				} else if (line.startsWith("Transfer failed")) {
					setIsTransferring(false);
					notify("error", {
						header: "Transfer failed",
						content: "Check the transfer logs for details.",
					});
					utils.invalidate();
				}
			},
			onError(error) {
				setIsTransferring(false);
				notify("error", { header: "Transfer failed", content: error.message });
			},
		},
	);

	const onSubmit = (values: TransferForm) => {
		setRequest({
			targetServerId:
				values.targetServerId === LOCAL_SERVER ? null : values.targetServerId,
			removeSourceData: values.removeSourceData,
		});
		setLogs([]);
		setIsDrawerOpen(true);
		setIsTransferring(true);
		setIsOpen(false);
	};

	const submit = form.handleSubmit(onSubmit);
	const showTrigger = children !== undefined || open === undefined;

	return (
		<>
			{showTrigger && (
				<Trigger onOpen={() => setIsOpen(true)}>
					{children ?? (
						<Button iconName="share" loading={isTransferring}>
							Transfer
						</Button>
					)}
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				header="Transfer to another server"
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel={targets.length > 0 ? "Transfer" : undefined}
						onPrimary={() => void submit()}
						loading={isTransferring}
					/>
				}
			>
				<SpaceBetween size="l">
					<Box variant="p">
						Moves this service with its volumes, bind mounts, file mounts and
						configuration to the selected server, then deploys it there.
					</Box>
					{targets.length === 0 ? (
						<Alert type="info">
							There are no other servers available to transfer this service to.
						</Alert>
					) : (
						<form
							onSubmit={(event) => {
								event.preventDefault();
								void submit();
							}}
						>
							<SpaceBetween size="l">
								<RhfSelect
									control={form.control}
									name="targetServerId"
									label="Target server"
									placeholder="Choose a server"
									options={targets.map((server) => ({
										value: server.serverId,
										label: server.name,
									}))}
								/>
								<RhfCheckbox
									control={form.control}
									name="removeSourceData"
									label="Remove volumes from the source server after the transfer"
								/>
								<Alert type="warning">
									<ul className="list-disc space-y-1 pl-4">
										<li>The service is stopped while its data is copied.</li>
										<li>
											Point your DNS records to the new server; certificates are
											issued again there.
										</li>
										<li>
											Networks that only exist on the current server are
											detached.
										</li>
										<li>
											Bind mount host paths are copied but never deleted from
											the source server.
										</li>
									</ul>
								</Alert>
							</SpaceBetween>
						</form>
					)}
				</SpaceBetween>
			</Modal>
			<DrawerLogs
				isOpen={isDrawerOpen}
				onClose={() => setIsDrawerOpen(false)}
				filteredLogs={logs}
			/>
		</>
	);
};
