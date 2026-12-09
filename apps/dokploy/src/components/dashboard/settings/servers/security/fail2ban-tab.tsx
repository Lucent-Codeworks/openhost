import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import Toggle from "@cloudscape-design/components/toggle";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfCustom, RhfInput, RhfTextarea } from "~/components/kit/rhf";
import { api } from "~/utils/api";
import { BannedIps } from "./banned-ips";
import { ErrorState, LoadingState, SectionHeader } from "./section-header";

const ipOrCidr = z.union([z.ipv4(), z.ipv6(), z.cidrv4(), z.cidrv6()]);

const Fail2banSchema = z.object({
	permanentBan: z.boolean(),
	bantimeMinutes: z.number().int().min(1).max(525_600),
	findtimeMinutes: z.number().int().min(1).max(1440),
	maxretry: z.number().int().min(1).max(100),
	ignoreip: z.string().refine(
		(value) =>
			value
				.split(/\s+/)
				.filter(Boolean)
				.every((ip) => ipOrCidr.safeParse(ip).success),
		"Each entry must be a valid IP address or CIDR range",
	),
});

type Fail2banForm = z.infer<typeof Fail2banSchema>;

const durationOptions = [
	{ value: "temporary", label: "Temporary" },
	{ value: "permanent", label: "Permanent" },
];

interface Props {
	serverId: string;
	canEdit: boolean;
}

export const Fail2banTab = ({ serverId, canEdit }: Props) => {
	const { data, isPending, isError, error, refetch, isRefetching } =
		api.serverSecurity.fail2banStatus.useQuery({ serverId }, { retry: false });
	const configure = api.serverSecurity.configureFail2ban.useMutation();
	const setEnabled = api.serverSecurity.setFail2banEnabled.useMutation();

	const form = useForm<Fail2banForm>({
		resolver: zodResolver(Fail2banSchema),
		defaultValues: {
			permanentBan: false,
			bantimeMinutes: 60,
			findtimeMinutes: 10,
			maxretry: 5,
			ignoreip: "",
		},
	});

	useEffect(() => {
		if (!data) return;
		const bantime = data.config?.bantime ?? 3600;
		const permanentBan = bantime === -1;
		form.reset({
			permanentBan,
			bantimeMinutes: permanentBan ? 60 : Math.round(bantime / 60),
			findtimeMinutes: Math.round((data.config?.findtime ?? 600) / 60),
			maxretry: data.config?.maxretry ?? 5,
			ignoreip: (data.config?.ignoreip ?? [])
				.filter((ip) => !(data.panelIps ?? []).includes(ip))
				.join("\n"),
		});
	}, [data, form]);

	const onSubmit = form.handleSubmit(async (values) => {
		try {
			await configure.mutateAsync({
				serverId,
				bantime: values.permanentBan ? -1 : values.bantimeMinutes * 60,
				findtime: values.findtimeMinutes * 60,
				maxretry: values.maxretry,
				ignoreip: values.ignoreip.split(/\s+/).filter(Boolean),
			});
			notify("success", {
				header: data?.installed
					? "Fail2ban updated"
					: "Fail2ban installed and enabled",
			});
			await refetch();
		} catch (err) {
			notify("error", {
				header: "Couldn't configure Fail2ban",
				content: (err as Error).message,
			});
		}
	});

	const permanentBan = form.watch("permanentBan");

	if (isPending) return <LoadingState label="Checking Fail2ban status..." />;
	if (isError)
		return (
			<ErrorState
				message={error.message}
				onRetry={() => refetch()}
				isRetrying={isRefetching}
			/>
		);

	const panelIps = data.panelIps ?? [];
	const jails = data.jails ?? [];

	return (
		<SpaceBetween size="l">
			<SectionHeader
				title="Fail2ban"
				description="Bans IPs that repeatedly fail to authenticate over SSH."
				onRefresh={() => refetch()}
				isRefreshing={isRefetching}
			/>

			<Container
				header={
					<Header
						variant="h3"
						actions={
							data.installed && (
								<Toggle
									checked={data.active}
									disabled={!canEdit || setEnabled.isPending}
									onChange={async ({ detail }) => {
										try {
											await setEnabled.mutateAsync({
												serverId,
												enabled: detail.checked,
											});
											notify("success", {
												header: detail.checked
													? "Fail2ban enabled"
													: "Fail2ban disabled",
											});
											await refetch();
										} catch (err) {
											notify("error", {
												header: "Couldn't change Fail2ban",
												content: (err as Error).message,
											});
										}
									}}
								>
									Enabled
								</Toggle>
							)
						}
					>
						Status
					</Header>
				}
			>
				<KeyValuePairs
					columns={3}
					items={[
						{
							label: "Installed",
							value: (
								<StatusIndicator type={data.installed ? "success" : "stopped"}>
									{data.installed ? "Yes" : "No"}
								</StatusIndicator>
							),
						},
						{
							label: "Service",
							value: (
								<StatusIndicator type={data.active ? "success" : "stopped"}>
									{data.active ? "Active" : "Inactive"}
								</StatusIndicator>
							),
						},
						{
							label: "Configuration",
							value:
								data.installed && !data.managedByDokploy ? (
									<StatusIndicator type="warning">
										Not managed by openhost
									</StatusIndicator>
								) : data.installed ? (
									"Managed by openhost"
								) : (
									"-"
								),
						},
					]}
				/>
			</Container>

			<form
				onSubmit={(e) => {
					e.preventDefault();
					onSubmit();
				}}
			>
				<Form
					actions={
						<Button
							variant="primary"
							formAction="submit"
							disabled={!canEdit}
							loading={configure.isPending}
						>
							{data.installed ? "Save configuration" : "Install and enable"}
						</Button>
					}
				>
					<Container header={<Header variant="h3">Configuration</Header>}>
						<SpaceBetween size="l">
							<ColumnLayout columns={3}>
								<RhfInput
									control={form.control}
									name="maxretry"
									type="number"
									label="Max retries"
									description="Failures before a ban."
									disabled={!canEdit}
								/>
								<RhfInput
									control={form.control}
									name="findtimeMinutes"
									type="number"
									label="Find time (minutes)"
									description="Window to count failures."
									disabled={!canEdit}
								/>
								<SpaceBetween size="xs">
									<RhfCustom
										control={form.control}
										name="permanentBan"
										label="Ban duration"
										description={
											permanentBan
												? "Banned IPs stay blocked until you unban them."
												: "Minutes a banned IP stays blocked."
										}
										render={({ value, onChange }) => (
											<Select
												disabled={!canEdit}
												selectedOption={durationOptions[value ? 1 : 0] ?? null}
												onChange={({ detail }) =>
													onChange(detail.selectedOption.value === "permanent")
												}
												options={durationOptions}
											/>
										)}
									/>
									{!permanentBan && (
										<RhfInput
											control={form.control}
											name="bantimeMinutes"
											type="number"
											disabled={!canEdit}
										/>
									)}
								</SpaceBetween>
							</ColumnLayout>
							<RhfTextarea
								control={form.control}
								name="ignoreip"
								label="Whitelisted IPs"
								description={
									panelIps.length > 0
										? `One IP or CIDR range per line; these are never banned. The openhost panel (${panelIps.join(", ")}) is always whitelisted.`
										: "One IP or CIDR range per line; these are never banned."
								}
								placeholder={"203.0.113.10\n198.51.100.0/24"}
								rows={3}
								disabled={!canEdit}
							/>
						</SpaceBetween>
					</Container>
				</Form>
			</form>

			{data.active && (
				<>
					<BannedIps
						serverId={serverId}
						bans={data.bans ?? []}
						panelIps={panelIps}
						canBanManually={jails.some(
							(jail) => jail.name === "dokploy-manual",
						)}
						canEdit={canEdit}
						onChange={refetch}
					/>
					<Table
						variant="container"
						items={jails}
						trackBy="name"
						header={<Header counter={`(${jails.length})`}>Jails</Header>}
						empty={
							<Box textAlign="center" color="inherit" padding="s">
								No active jails
							</Box>
						}
						columnDefinitions={[
							{ id: "name", header: "Jail", cell: (j) => j.name },
							{
								id: "failing",
								header: "Currently failing",
								cell: (j) => j.currentlyFailed,
							},
							{
								id: "banned",
								header: "Currently banned",
								cell: (j) => j.currentlyBanned,
							},
							{
								id: "total",
								header: "Total banned",
								cell: (j) => j.totalBanned,
							},
						]}
					/>
				</>
			)}
		</SpaceBetween>
	);
};
