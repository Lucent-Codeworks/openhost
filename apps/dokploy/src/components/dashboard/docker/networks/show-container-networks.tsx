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

interface Network {
	Aliases: string[] | null;
	MacAddress: string;
	Gateway: string;
	IPAddress: string;
	IPPrefixLen: number;
}

export const ShowContainerNetworks = ({
	containerId,
	serverId,
	open,
	onOpenChange,
}: Props) => {
	const { data, isPending } = api.docker.getConfig.useQuery(
		{ containerId, serverId },
		{ enabled: open && !!containerId },
	);
	const networks: Record<string, Network> =
		data?.NetworkSettings?.Networks ?? {};
	const items = Object.entries(networks).map(([name, network]) => ({
		name,
		...network,
	}));

	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			size="large"
			header="Container networks"
			footer={
				<ModalFooter onCancel={() => onOpenChange(false)} cancelLabel="Close" />
			}
		>
			<Table
				variant="embedded"
				loading={isPending}
				loadingText="Loading networks"
				items={items}
				empty={<Box textAlign="center">No networks.</Box>}
				columnDefinitions={[
					{ id: "name", header: "Network", cell: (n) => n.name },
					{
						id: "ip",
						header: "IP address",
						cell: (n) =>
							n.IPAddress ? (
								<Box variant="code">{`${n.IPAddress}/${n.IPPrefixLen}`}</Box>
							) : (
								"-"
							),
					},
					{
						id: "gateway",
						header: "Gateway",
						cell: (n) =>
							n.Gateway ? <Box variant="code">{n.Gateway}</Box> : "-",
					},
					{
						id: "mac",
						header: "MAC address",
						cell: (n) =>
							n.MacAddress ? <Box variant="code">{n.MacAddress}</Box> : "-",
					},
					{
						id: "aliases",
						header: "Aliases",
						cell: (n) => n.Aliases?.join(", ") || "-",
					},
				]}
			/>
		</Modal>
	);
};
