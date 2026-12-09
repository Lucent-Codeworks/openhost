import { useCollection } from "@cloudscape-design/collection-hooks";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useState } from "react";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";

const MANUAL_JAIL = "dokploy-manual";
const ipSchema = z.union([z.ipv4(), z.ipv6()]);

interface Ban {
	ip: string;
	jail: string;
	bannedAt: string | null;
	expiresAt: string | null;
	permanent: boolean;
}

interface Props {
	serverId: string;
	bans: Ban[];
	panelIps: string[];
	canBanManually: boolean;
	canEdit: boolean;
	onChange: () => Promise<unknown>;
}

const banKey = (ban: Ban) => `${ban.jail}-${ban.ip}`;

const Empty = ({ children }: { children: string }) => (
	<Box textAlign="center" color="inherit" padding="s">
		{children}
	</Box>
);

export const BannedIps = ({
	serverId,
	bans,
	panelIps,
	canBanManually,
	canEdit,
	onChange,
}: Props) => {
	const [banOpen, setBanOpen] = useState(false);
	const [unbanOpen, setUnbanOpen] = useState(false);
	const [ipToBan, setIpToBan] = useState("");
	const [selected, setSelected] = useState<Ban | null>(null);
	const banIp = api.serverSecurity.banIp.useMutation();
	const unbanIp = api.serverSecurity.unbanIp.useMutation();

	const { items, collectionProps, filterProps } = useCollection(bans, {
		filtering: {
			filteringFunction: (ban, text) => {
				const term = text.trim().toLowerCase();
				return ban.ip.includes(term) || ban.jail.includes(term);
			},
			empty: <Empty>No banned IPs</Empty>,
			noMatch: <Empty>No matches</Empty>,
		},
		sorting: {
			defaultState: {
				sortingColumn: { sortingField: "bannedAt" },
				isDescending: true,
			},
		},
	});

	const current = selected
		? (bans.find((b) => banKey(b) === banKey(selected)) ?? null)
		: null;

	const trimmedIp = ipToBan.trim();
	const ipError = !trimmedIp
		? undefined
		: !ipSchema.safeParse(trimmedIp).success
			? "Enter a valid IPv4 or IPv6 address."
			: panelIps.includes(trimmedIp)
				? "This is the openhost panel's IP."
				: undefined;

	const handleBan = async () => {
		try {
			await banIp.mutateAsync({ serverId, ip: trimmedIp });
			notify("success", { header: `Banned ${trimmedIp} permanently` });
			setIpToBan("");
			setBanOpen(false);
			await onChange();
		} catch (err) {
			notify("error", {
				header: `Couldn't ban ${trimmedIp}`,
				content: (err as Error).message,
			});
		}
	};

	const handleUnban = async () => {
		if (!current) return;
		try {
			await unbanIp.mutateAsync({
				serverId,
				jail: current.jail,
				ip: current.ip,
			});
			notify("success", { header: `Unbanned ${current.ip}` });
			setSelected(null);
			await onChange();
		} catch (err) {
			notify("error", {
				header: `Couldn't unban ${current.ip}`,
				content: (err as Error).message,
			});
		}
	};

	return (
		<>
			<Table
				{...collectionProps}
				variant="container"
				items={items}
				trackBy={banKey}
				selectionType="single"
				selectedItems={current ? [current] : []}
				onSelectionChange={({ detail }) =>
					setSelected(detail.selectedItems[0] ?? null)
				}
				header={
					<Header
						counter={`(${bans.length})`}
						description="Manual bans block an IP on every port until you unban it. Times use the server's timezone."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									disabled={!canEdit || !current}
									loading={unbanIp.isPending}
									onClick={() => setUnbanOpen(true)}
								>
									Unban
								</Button>
								<Button
									disabled={!canEdit || !canBanManually}
									disabledReason={
										canBanManually
											? undefined
											: "Save the Fail2ban configuration above to enable manual bans."
									}
									onClick={() => setBanOpen(true)}
								>
									Ban IP
								</Button>
							</SpaceBetween>
						}
					>
						Banned IPs
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find by IP or jail"
					/>
				}
				columnDefinitions={[
					{
						id: "ip",
						header: "IP address",
						cell: (b) => <Box variant="code">{b.ip}</Box>,
						sortingField: "ip",
					},
					{
						id: "jail",
						header: "Source",
						cell: (b) =>
							b.jail === MANUAL_JAIL ? (
								<Badge color="blue">Manual</Badge>
							) : (
								<Badge>{b.jail}</Badge>
							),
						sortingField: "jail",
					},
					{
						id: "bannedAt",
						header: "Banned at",
						cell: (b) => b.bannedAt ?? "-",
						sortingField: "bannedAt",
					},
					{
						id: "expires",
						header: "Expires",
						cell: (b) =>
							b.permanent ? (
								<StatusIndicator type="stopped">Permanent</StatusIndicator>
							) : (
								(b.expiresAt ?? "-")
							),
					},
				]}
			/>

			<Modal
				visible={banOpen}
				onDismiss={() => setBanOpen(false)}
				header="Ban IP permanently"
				footer={
					<ModalFooter
						onCancel={() => setBanOpen(false)}
						primaryLabel="Ban"
						onPrimary={handleBan}
						loading={banIp.isPending}
						disabled={!trimmedIp || !!ipError}
					/>
				}
			>
				<FormField
					label="IP address"
					description="Blocked on every port of this server until you unban it."
					errorText={ipError}
				>
					<Input
						value={ipToBan}
						placeholder="203.0.113.10"
						onChange={({ detail }) => setIpToBan(detail.value)}
					/>
				</FormField>
			</Modal>

			<DialogAction
				open={unbanOpen}
				onOpenChange={setUnbanOpen}
				title="Unban IP"
				confirmLabel="Unban"
				description={
					current ? `Remove ${current.ip} from the ${current.jail} jail?` : ""
				}
				onClick={handleUnban}
			/>
		</>
	);
};
