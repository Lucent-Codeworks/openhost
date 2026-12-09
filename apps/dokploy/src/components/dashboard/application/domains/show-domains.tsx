import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, {
	type StatusIndicatorProps,
} from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";
import { DnsHelperModal } from "./dns-helper-modal";
import { AddDomain } from "./handle-domain";
import { HandleForwardAuth } from "./handle-forward-auth";
import { COMPOSE_REDEPLOY_TOAST, ComposeRedeployAlert } from "./redeploy-hint";

type Domain = RouterOutputs["domain"]["byApplicationId"][number];
type DnsCheck = RouterOutputs["domain"]["validateDomain"] | "checking" | Error;
type Dialog = "edit" | "dns" | "sso" | "delete" | null;

interface Props {
	id: string;
	type: "application" | "compose";
}

const domainUrl = (d: Domain) =>
	`${d.https ? "https" : "http"}://${d.host}${d.path ?? ""}`;

// Generated sslip.io hosts resolve to the server by construction.
const needsDns = (d: Domain) => !d.host.endsWith(".sslip.io");

const dnsStatus = (
	check: DnsCheck | undefined,
): { type: StatusIndicatorProps.Type; label: string; detail?: string } => {
	if (!check) return { type: "pending", label: "Not checked" };
	if (check === "checking") return { type: "loading", label: "Checking" };
	if (check instanceof Error)
		return { type: "error", label: "Check failed", detail: check.message };
	if (check.ipMismatch)
		return {
			type: "warning",
			label: "Points elsewhere",
			detail: check.resolvedIp ? `Resolves to ${check.resolvedIp}` : undefined,
		};
	if (check.isValid)
		return {
			type: "success",
			label: check.cdnProvider
				? `Behind ${check.cdnProvider}`
				: "Resolves here",
			detail: check.resolvedIp,
		};
	return { type: "error", label: "Not resolving", detail: check.error };
};

const certificateLabel = (d: Domain) =>
	d.certificateType === "letsencrypt"
		? "Let's Encrypt"
		: d.certificateType === "custom"
			? `Resolver ${d.customCertResolver ?? ""}`.trim()
			: "No certificate";

export const ShowDomains = ({ id, type }: Props) => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canCreate = !!permissions?.domain.create;
	const canDelete = !!permissions?.domain.delete;
	const { data: service } =
		type === "application"
			? api.application.one.useQuery({ applicationId: id }, { enabled: !!id })
			: api.compose.one.useQuery({ composeId: id }, { enabled: !!id });
	const { data: ip } = api.settings.getIp.useQuery();
	const serverIp = service?.server?.ipAddress?.toString() || ip?.toString();

	const {
		data: rawData,
		isPending,
		isFetching,
		refetch,
	} = type === "application"
		? api.domain.byApplicationId.useQuery(
				{ applicationId: id },
				{ enabled: !!id },
			)
		: api.domain.byComposeId.useQuery({ composeId: id }, { enabled: !!id });
	// Both endpoints return domain rows; they differ only in the joined relations.
	const data = (rawData ?? []) as Domain[];
	const validate = api.domain.validateDomain.useMutation();
	const toggleEnable = api.domain.toggleEnable.useMutation();
	const remove = api.domain.delete.useMutation();

	const [checks, setChecks] = useState<Record<string, DnsCheck>>({});
	const [dialog, setDialog] = useState<Dialog>(null);

	const { items, collectionProps, filterProps, filteredItemsCount, actions } =
		useCollection(data, {
			filtering: {
				filteringFunction: (d, text) =>
					`${d.host} ${d.serviceName ?? ""}`
						.toLowerCase()
						.includes(text.toLowerCase()),
				empty: (
					<Box textAlign="center" color="inherit">
						<SpaceBetween size="xs">
							<b>No domains</b>
							<Box variant="p" color="inherit">
								Add a domain to reach the{" "}
								{type === "application" ? "application" : "services"} from the
								web.
							</Box>
						</SpaceBetween>
					</Box>
				),
				noMatch: (
					<Box textAlign="center" color="inherit">
						No domains match the filter.
					</Box>
				),
			},
			sorting: { defaultState: { sortingColumn: { sortingField: "host" } } },
			selection: { trackBy: "domainId" },
		});
	const selected = collectionProps.selectedItems?.[0] as Domain | undefined;

	const refresh = async () => {
		await refetch();
		if (type === "application")
			await utils.application.readTraefikConfig.invalidate({
				applicationId: id,
			});
	};

	const checkDns = async (targets: Domain[]) => {
		const hosts = targets.filter(needsDns).map((d) => d.host);
		setChecks((prev) => ({
			...prev,
			...Object.fromEntries(hosts.map((h) => [h, "checking" as const])),
		}));
		await Promise.all(
			hosts.map(async (host) => {
				let result: DnsCheck;
				try {
					result = await validate.mutateAsync({
						domain: host,
						serverId: service?.serverId ?? undefined,
					});
				} catch (error) {
					result = new Error(
						error instanceof Error ? error.message : "Unknown error",
					);
				}
				setChecks((prev) => ({ ...prev, [host]: result }));
			}),
		);
	};

	const setEnabled = async (d: Domain) => {
		try {
			const result = await toggleEnable.mutateAsync({ domainId: d.domainId });
			notify("success", {
				header: result.enabled
					? `${d.host} is enabled`
					: `${d.host} is disabled and no longer routed`,
				content: result.requiresRedeploy ? COMPOSE_REDEPLOY_TOAST : undefined,
			});
			await refresh();
		} catch (error) {
			notify("error", {
				header: `Couldn't update ${d.host}`,
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	const deleteDomain = async (d: Domain) => {
		try {
			await remove.mutateAsync({ domainId: d.domainId });
			actions.setSelectedItems([]);
			notify("success", {
				header: `${d.host} was deleted`,
				content: type === "compose" ? COMPOSE_REDEPLOY_TOAST : undefined,
			});
			await refresh();
		} catch (error) {
			notify("error", {
				header: `Couldn't delete ${d.host}`,
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	const checking = Object.values(checks).includes("checking");

	return (
		<SpaceBetween size="m">
			{type === "compose" && data.length > 0 && <ComposeRedeployAlert />}
			<Table
				{...collectionProps}
				variant="container"
				selectionType={canCreate || canDelete ? "single" : undefined}
				loading={isPending}
				loadingText="Loading domains"
				items={items}
				trackBy="domainId"
				header={
					<Header
						counter={`(${data.length})`}
						description={
							type === "application"
								? "Where the application is reachable. Changes are routed straight away, without a redeploy."
								: "Where the services are reachable."
						}
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh domains"
									loading={isFetching && !isPending}
									onClick={() => void refresh()}
								/>
								<Button
									disabled={checking || data.length === 0}
									onClick={() => void checkDns(selected ? [selected] : data)}
								>
									{selected ? "Check DNS" : "Check all DNS"}
								</Button>
								<ButtonDropdown
									disabled={!selected}
									items={[
										{ id: "edit", text: "Edit", disabled: !canCreate },
										{
											id: "dns",
											text: "DNS setup guide",
											disabled: !selected || !needsDns(selected),
										},
										...(type === "application"
											? [
													{
														id: "sso",
														text: "Single sign-on",
														disabled: !canCreate,
													},
												]
											: []),
										{
											id: "toggle",
											text: selected?.enabled ? "Disable" : "Enable",
											disabled: !canCreate,
										},
										{ id: "delete", text: "Delete", disabled: !canDelete },
									]}
									onItemClick={({ detail }) => {
										if (!selected) return;
										if (detail.id === "toggle") void setEnabled(selected);
										else setDialog(detail.id as Dialog);
									}}
								>
									Actions
								</ButtonDropdown>
								{canCreate && (
									<AddDomain id={id} type={type}>
										<Button variant="primary">Add domain</Button>
									</AddDomain>
								)}
							</SpaceBetween>
						}
					>
						Domains
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find domains"
						countText={`${filteredItemsCount} ${filteredItemsCount === 1 ? "match" : "matches"}`}
					/>
				}
				columnDefinitions={[
					{
						id: "host",
						header: "Domain",
						isRowHeader: true,
						sortingField: "host",
						cell: (d) => (
							<Link href={domainUrl(d)} external>
								{d.host}
								{d.path && d.path !== "/" ? d.path : ""}
							</Link>
						),
					},
					...(type === "compose"
						? [
								{
									id: "service",
									header: "Service",
									sortingField: "serviceName",
									cell: (d: Domain) => d.serviceName ?? "-",
								},
							]
						: []),
					{
						id: "status",
						header: "Status",
						sortingComparator: (a, b) => Number(b.enabled) - Number(a.enabled),
						cell: (d) =>
							d.enabled ? (
								<StatusIndicator>Enabled</StatusIndicator>
							) : (
								<StatusIndicator type="stopped">Disabled</StatusIndicator>
							),
					},
					{
						id: "dns",
						header: "DNS",
						cell: (d) => {
							if (!needsDns(d))
								return <StatusIndicator>Generated</StatusIndicator>;
							const status = dnsStatus(checks[d.host]);
							return (
								<div>
									<StatusIndicator type={status.type}>
										{status.label}
									</StatusIndicator>
									{status.detail && (
										<Box fontSize="body-s" color="text-body-secondary">
											{status.detail}
										</Box>
									)}
								</div>
							);
						},
					},
					{
						id: "protocol",
						header: "Protocol",
						sortingComparator: (a, b) => Number(b.https) - Number(a.https),
						cell: (d) =>
							d.https ? (
								<div>
									HTTPS
									<Box fontSize="body-s" color="text-body-secondary">
										{certificateLabel(d)}
									</Box>
								</div>
							) : (
								"HTTP"
							),
					},
					{
						id: "port",
						header: "Container port",
						sortingField: "port",
						cell: (d) => d.port ?? "-",
					},
					{
						id: "middlewares",
						header: "Middlewares",
						cell: (d) =>
							d.middlewares?.length ? (
								<Box variant="code">{d.middlewares.join(", ")}</Box>
							) : (
								"-"
							),
					},
				]}
			/>
			{selected && (
				<>
					<AddDomain
						id={id}
						type={type}
						domainId={selected.domainId}
						open={dialog === "edit"}
						onOpenChange={(open) => !open && setDialog(null)}
					/>
					<DnsHelperModal
						domain={{
							host: selected.host,
							https: selected.https,
							path: selected.path || undefined,
						}}
						serverIp={serverIp}
						open={dialog === "dns"}
						onOpenChange={(open) => !open && setDialog(null)}
					/>
					{type === "application" && (
						<HandleForwardAuth
							domainId={selected.domainId}
							applicationId={id}
							open={dialog === "sso"}
							onOpenChange={(open) => !open && setDialog(null)}
						/>
					)}
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(open) => !open && setDialog(null)}
						title={`Delete ${selected.host}?`}
						confirmLabel="Delete"
						description="The domain stops being routed. DNS records you created stay as they are."
						onClick={() => deleteDomain(selected)}
					/>
				</>
			)}
		</SpaceBetween>
	);
};
