import Box from "@cloudscape-design/components/box";
import Modal from "@cloudscape-design/components/modal";
import Table from "@cloudscape-design/components/table";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";

interface Props {
	containerId: string;
	serverId?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

interface Mount {
	Type: string;
	Source: string;
	Destination: string;
	Mode: string;
	RW: boolean;
	Propagation: string;
	Name?: string;
	Driver?: string;
}

export const ShowContainerMounts = ({
	containerId,
	serverId,
	open,
	onOpenChange,
}: Props) => {
	const { data, isPending } = api.docker.getConfig.useQuery(
		{ containerId, serverId },
		{ enabled: open && !!containerId },
	);
	const mounts: Mount[] = data?.Mounts ?? [];

	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			size="large"
			header="Container mounts"
			footer={
				<ModalFooter onCancel={() => onOpenChange(false)} cancelLabel="Close" />
			}
		>
			<Table
				variant="embedded"
				loading={isPending}
				loadingText="Loading mounts"
				items={mounts}
				empty={<Box textAlign="center">No mounts.</Box>}
				columnDefinitions={[
					{ id: "type", header: "Type", cell: (m) => m.Type },
					{
						id: "source",
						header: "Source",
						cell: (m) => <Box variant="code">{m.Name || m.Source}</Box>,
					},
					{
						id: "destination",
						header: "Destination",
						cell: (m) => <Box variant="code">{m.Destination}</Box>,
					},
					{ id: "mode", header: "Mode", cell: (m) => m.Mode || "-" },
					{
						id: "rw",
						header: "Access",
						cell: (m) => (m.RW ? "Read/write" : "Read-only"),
					},
				]}
			/>
		</Modal>
	);
};
