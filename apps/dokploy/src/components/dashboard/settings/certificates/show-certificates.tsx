import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Popover from "@cloudscape-design/components/popover";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { AlertBlock } from "~/components/shared/alert-block";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { HandleCertificate } from "./handle-certificate";
import {
	extractLeafCommonName,
	getCertificateChainExpirationDetails,
	getCertificateChainInfo,
	getExpirationStatus,
} from "./utils";

const STATUS: Record<string, StatusIndicatorProps.Type> = {
	expired: "error",
	warning: "warning",
	valid: "success",
	unknown: "stopped",
};

export const ShowCertificates = () => {
	const { mutateAsync, isPending: isRemoving } =
		api.certificates.remove.useMutation();
	const { data, isPending, refetch } = api.certificates.all.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();

	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
	const certificates = data ?? [];
	const selected =
		certificates.find((c) => c.certificateId === selectedId) ?? null;

	const handleDelete = async () => {
		if (!selected) return;
		try {
			await mutateAsync({ certificateId: selected.certificateId });
			notify("success", { header: `Deleted ${selected.name}` });
			setSelectedId(null);
			refetch();
		} catch {
			notify("error", { header: "Couldn't delete the certificate" });
		}
	};

	return (
		<SpaceBetween size="l">
			<AlertBlock type="warning">
				Certificates are written to the Traefik directory and used to secure
				your applications. An invalid certificate can break Traefik and make
				your applications unreachable.
			</AlertBlock>
			<Table
				variant="full-page"
				loading={isPending}
				loadingText="Loading certificates"
				items={certificates}
				trackBy="certificateId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.certificateId ?? null)
				}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={`(${certificates.length})`}
						description="Custom TLS certificates served by Traefik."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								{permissions?.certificate.delete && (
									<Button
										disabled={!selected}
										loading={isRemoving}
										onClick={() => setDialog("delete")}
									>
										Delete
									</Button>
								)}
								{permissions?.certificate.update && (
									<Button
										disabled={!selected}
										onClick={() => setDialog("edit")}
									>
										Edit
									</Button>
								)}
								{permissions?.certificate.create && <HandleCertificate />}
							</SpaceBetween>
						}
					>
						Certificates
					</Header>
				}
				empty={
					<Box textAlign="center" color="inherit" padding="s">
						<SpaceBetween size="xs">
							<b>No certificates</b>
							<Box color="inherit">
								Add one to serve your own TLS certificate.
							</Box>
						</SpaceBetween>
					</Box>
				}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						cell: (c) => c.name,
						isRowHeader: true,
					},
					{
						id: "cn",
						header: "Common name",
						cell: (c) => extractLeafCommonName(c.certificateData) || "-",
					},
					{
						id: "server",
						header: "Server",
						cell: (c) =>
							c.server
								? `${c.server.name} (${c.server.ipAddress})`
								: "openhost (local)",
					},
					{
						id: "expires",
						header: "Expiration",
						cell: (c) => {
							const exp = getExpirationStatus(c.certificateData);
							return (
								<StatusIndicator type={STATUS[exp.status] ?? "stopped"}>
									{exp.message}
									{c.autoRenew && exp.status !== "valid"
										? " (auto-renews)"
										: ""}
								</StatusIndicator>
							);
						},
					},
					{
						id: "chain",
						header: "Chain",
						cell: (c) => {
							const chain = getCertificateChainInfo(c.certificateData);
							if (!chain.isChain) return "-";
							const details = getCertificateChainExpirationDetails(
								c.certificateData,
							);
							return (
								<Popover
									size="large"
									header="Certificate chain"
									content={
										<SpaceBetween size="s">
											{details.map((cert) => (
												<div key={cert.index}>
													<Box variant="awsui-key-label">{cert.label}</Box>
													{cert.commonName && (
														<Box variant="small">CN: {cert.commonName}</Box>
													)}
													<StatusIndicator
														type={STATUS[cert.status] ?? "stopped"}
													>
														{cert.message}
													</StatusIndicator>
												</div>
											))}
										</SpaceBetween>
									}
								>
									{chain.count} certificates
								</Popover>
							);
						},
					},
				]}
			/>
			{selected && (
				<HandleCertificate
					certificateId={selected.certificateId}
					open={dialog === "edit"}
					onOpenChange={(open) => setDialog(open ? "edit" : null)}
				/>
			)}
			<DialogAction
				open={dialog === "delete"}
				onOpenChange={(open) => setDialog(open ? "delete" : null)}
				title="Delete certificate"
				confirmLabel="Delete"
				description={`Delete the ${selected?.name ?? ""} certificate? Applications using it fall back to Traefik's default certificate.`}
				onClick={handleDelete}
			/>
		</SpaceBetween>
	);
};
