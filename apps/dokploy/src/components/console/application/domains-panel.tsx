import { ChevronDown, ExternalLink, Plus, RotateCw } from "lucide-react";
import { useState } from "react";
import { DnsHelperModal } from "~/components/dashboard/application/domains/dns-helper-modal";
import { AddDomain } from "~/components/dashboard/application/domains/handle-domain";
import { HandleForwardAuth } from "~/components/dashboard/application/domains/handle-forward-auth";
import { DialogAction } from "~/components/shared/dialog-action";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { api, type RouterOutputs } from "~/utils/api";
import { Container, ContainerHeader } from "../container";
import { FilterBar } from "../filter-bar";
import { notify } from "../notify";
import { type ResourceColumn, ResourceTable } from "../resource-table";
import { StatusIndicator, type StatusType } from "../status-indicator";

type Domain = RouterOutputs["domain"]["byApplicationId"][number];
type DnsCheck = RouterOutputs["domain"]["validateDomain"] | "checking" | Error;

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

const keepMenuOpen = (event: Event) => event.preventDefault();

const domainUrl = (domain: Domain) =>
	`${domain.https ? "https" : "http"}://${domain.host}${domain.path ?? ""}`;

// Generated sslip.io hosts resolve to the server by construction.
const needsDns = (domain: Domain) => !domain.host.endsWith(".sslip.io");

const dnsStatus = (
	check: DnsCheck | undefined,
): { type: StatusType; label: string; detail?: string } => {
	if (!check) return { type: "pending", label: "Not checked" };
	if (check === "checking") return { type: "in-progress", label: "Checking" };
	if (check instanceof Error) {
		return { type: "error", label: "Check failed", detail: check.message };
	}
	if (check.ipMismatch) {
		return {
			type: "warning",
			label: "Points elsewhere",
			detail: check.resolvedIp ? `Resolves to ${check.resolvedIp}` : undefined,
		};
	}
	if (check.isValid) {
		return {
			type: "success",
			label: check.cdnProvider
				? `Behind ${check.cdnProvider}`
				: "Resolves here",
			detail: check.resolvedIp,
		};
	}
	return { type: "error", label: "Not resolving", detail: check.error };
};

export const DomainsPanel = ({
	applicationId,
	serverId,
	serverIp,
}: {
	applicationId: string;
	serverId?: string | null;
	serverIp?: string;
}) => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canCreate = !!permissions?.domain.create;
	const canDelete = !!permissions?.domain.delete;

	const {
		data: domains = [],
		isPending,
		isFetching,
		refetch,
	} = api.domain.byApplicationId.useQuery({ applicationId });
	const validate = api.domain.validateDomain.useMutation();
	const toggleEnable = api.domain.toggleEnable.useMutation();
	const remove = api.domain.delete.useMutation();

	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [query, setQuery] = useState("");
	const [checks, setChecks] = useState<Record<string, DnsCheck>>({});

	const selected = domains.find((d) => d.domainId === selectedId);
	const filtered = domains.filter((d) =>
		d.host.toLowerCase().includes(query.trim().toLowerCase()),
	);

	const refresh = async () => {
		await refetch();
		await utils.application.one.invalidate({ applicationId });
	};

	const checkDns = async (targets: Domain[]) => {
		const hosts = targets.filter(needsDns).map((d) => d.host);
		setChecks((prev) => ({
			...prev,
			...Object.fromEntries(hosts.map((host) => [host, "checking" as const])),
		}));
		await Promise.all(
			hosts.map(async (host) => {
				let result: DnsCheck;
				try {
					result = await validate.mutateAsync({
						domain: host,
						serverId: serverId ?? undefined,
					});
				} catch (error) {
					result = new Error(errorMessage(error));
				}
				setChecks((prev) => ({ ...prev, [host]: result }));
			}),
		);
	};

	const setEnabled = async (domain: Domain) => {
		try {
			const result = await toggleEnable.mutateAsync({
				domainId: domain.domainId,
			});
			notify("success", {
				header: result.enabled
					? `${domain.host} is enabled`
					: `${domain.host} is disabled and no longer routed`,
			});
			await refresh();
		} catch (error) {
			notify("error", {
				header: `Couldn't update ${domain.host}`,
				content: errorMessage(error),
			});
		}
	};

	const deleteDomain = async (domain: Domain) => {
		try {
			await remove.mutateAsync({ domainId: domain.domainId });
			setSelectedId(null);
			notify("success", { header: `${domain.host} was deleted` });
			await refresh();
		} catch (error) {
			notify("error", {
				header: `Couldn't delete ${domain.host}`,
				content: errorMessage(error),
			});
		}
	};

	const columns: ResourceColumn<Domain>[] = [
		{
			id: "host",
			header: "Domain",
			isRowHeader: true,
			sortValue: (d) => d.host,
			cell: (d) => (
				<a
					href={domainUrl(d)}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-1 break-all text-primary hover:underline"
				>
					{d.host}
					{d.path && d.path !== "/" ? d.path : ""}
					<ExternalLink aria-hidden className="size-3 shrink-0" />
				</a>
			),
		},
		{
			id: "status",
			header: "Status",
			sortValue: (d) => (d.enabled ? 0 : 1),
			cell: (d) =>
				d.enabled ? (
					<StatusIndicator type="success">Enabled</StatusIndicator>
				) : (
					<StatusIndicator type="stopped">Disabled</StatusIndicator>
				),
		},
		{
			id: "dns",
			header: "DNS",
			cell: (d) => {
				if (!needsDns(d)) {
					return <StatusIndicator type="success">Generated</StatusIndicator>;
				}
				const status = dnsStatus(checks[d.host]);
				return (
					<div>
						<StatusIndicator type={status.type}>{status.label}</StatusIndicator>
						{status.detail && (
							<div className="text-xs text-muted-foreground">
								{status.detail}
							</div>
						)}
					</div>
				);
			},
		},
		{
			id: "protocol",
			header: "Protocol",
			sortValue: (d) => (d.https ? "HTTPS" : "HTTP"),
			cell: (d) =>
				d.https ? (
					<div>
						HTTPS
						<div className="text-xs text-muted-foreground">
							{d.certificateType === "letsencrypt"
								? "Let's Encrypt"
								: d.certificateType === "custom"
									? `Resolver ${d.customCertResolver ?? ""}`.trim()
									: "No certificate"}
						</div>
					</div>
				) : (
					"HTTP"
				),
		},
		{
			id: "port",
			header: "Container port",
			sortValue: (d) => d.port ?? undefined,
			cell: (d) => <span className="font-mono">{d.port}</span>,
		},
		{
			id: "path",
			header: "Path",
			defaultHidden: true,
			sortValue: (d) => d.path ?? "/",
			cell: (d) => <span className="font-mono">{d.path || "/"}</span>,
		},
		{
			id: "middlewares",
			header: "Middlewares",
			defaultHidden: true,
			cell: (d) =>
				d.middlewares?.length ? (
					<span className="font-mono text-xs">{d.middlewares.join(", ")}</span>
				) : null,
		},
	];

	const checking = Object.values(checks).includes("checking");

	return (
		<Container
			disableContentPadding
			header={
				<ContainerHeader
					title="Domains"
					counter={domains.length}
					description="Where the application is reachable. Changes are routed straight away, without a redeploy."
					actions={
						<>
							<Button
								variant="outline"
								size="icon-sm"
								onClick={() => void refresh()}
								disabled={isFetching}
								aria-label="Refresh domains"
							>
								<RotateCw className={isFetching ? "animate-spin" : undefined} />
							</Button>
							<Button
								variant="outline"
								size="sm"
								onClick={() => void checkDns(selected ? [selected] : domains)}
								disabled={checking || domains.length === 0}
							>
								{selected ? "Check DNS" : "Check all DNS"}
							</Button>
							{(canCreate || canDelete) && (
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button variant="outline" size="sm" disabled={!selected}>
											Actions
											<ChevronDown className="opacity-70" />
										</Button>
									</DropdownMenuTrigger>
									{selected && (
										<DropdownMenuContent align="end" className="w-56">
											{canCreate && (
												<AddDomain
													id={applicationId}
													type="application"
													domainId={selected.domainId}
												>
													<DropdownMenuItem onSelect={keepMenuOpen}>
														Edit
													</DropdownMenuItem>
												</AddDomain>
											)}
											{needsDns(selected) && (
												<DnsHelperModal
													domain={{
														host: selected.host,
														https: selected.https,
														path: selected.path || undefined,
													}}
													serverIp={serverIp}
												>
													<DropdownMenuItem onSelect={keepMenuOpen}>
														DNS setup instructions
													</DropdownMenuItem>
												</DnsHelperModal>
											)}
											{canCreate && (
												<HandleForwardAuth
													domainId={selected.domainId}
													applicationId={applicationId}
												>
													<DropdownMenuItem onSelect={keepMenuOpen}>
														Single sign-on
													</DropdownMenuItem>
												</HandleForwardAuth>
											)}
											{canCreate && (
												<DropdownMenuItem
													onSelect={() => void setEnabled(selected)}
												>
													{selected.enabled ? "Disable" : "Enable"}
												</DropdownMenuItem>
											)}
											{canDelete && (
												<>
													<DropdownMenuSeparator />
													<DialogAction
														title={`Delete ${selected.host}?`}
														description="The application stops answering on this domain. DNS records you created stay as they are."
														type="destructive"
														onClick={() => deleteDomain(selected)}
													>
														<DropdownMenuItem
															onSelect={keepMenuOpen}
															variant="destructive"
														>
															Delete
														</DropdownMenuItem>
													</DialogAction>
												</>
											)}
										</DropdownMenuContent>
									)}
								</DropdownMenu>
							)}
							{canCreate && (
								<AddDomain id={applicationId} type="application">
									<Button size="sm">
										<Plus aria-hidden />
										Add domain
									</Button>
								</AddDomain>
							)}
						</>
					}
				/>
			}
		>
			<ResourceTable
				tableId="application-domains"
				ariaLabel="Domains"
				items={filtered}
				columns={columns}
				getRowId={(d) => d.domainId}
				loading={isPending}
				selection={{
					mode: "single",
					selectedId,
					onChange: setSelectedId,
				}}
				defaultSort={{ columnId: "host", desc: false }}
				filter={
					<FilterBar
						query={query}
						onQueryChange={setQuery}
						placeholder="Find domains"
						matchCount={filtered.length}
						totalCount={domains.length}
						onClear={() => setQuery("")}
					/>
				}
				empty={
					domains.length === 0 ? (
						<div className="flex flex-col items-center gap-1 py-6 text-sm">
							<span className="font-bold">No domains</span>
							<span className="text-muted-foreground">
								Add a domain to reach the application from the web.
							</span>
						</div>
					) : (
						<div className="py-6 text-center text-sm text-muted-foreground">
							No domains match the filter.
						</div>
					)
				}
			/>
		</Container>
	);
};
