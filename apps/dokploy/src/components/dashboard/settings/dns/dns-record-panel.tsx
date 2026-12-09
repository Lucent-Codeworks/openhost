import Alert from "@cloudscape-design/components/alert";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { Cloud, CloudOff } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import {
	RhfCustom,
	RhfInput,
	RhfSelect,
	RhfTextarea,
} from "~/components/kit/rhf";
import { api } from "~/utils/api";

export const DNS_RECORD_TYPES = [
	"A",
	"AAAA",
	"CNAME",
	"MX",
	"TXT",
	"NS",
	"SRV",
	"CAA",
	"PTR",
] as const;

type RecordType = (typeof DNS_RECORD_TYPES)[number];

export const PROXIABLE_TYPES: readonly string[] = ["A", "AAAA", "CNAME"];

const valueFields: Record<
	RecordType,
	{ label: string; placeholder: string; hint?: string }
> = {
	A: { label: "IPv4 address", placeholder: "203.0.113.10" },
	AAAA: { label: "IPv6 address", placeholder: "2001:db8::1" },
	CNAME: { label: "Target", placeholder: "app.example.com" },
	MX: {
		label: "Mail server",
		placeholder: "10 mail.example.com",
		hint: "Start with the priority, then the mail server.",
	},
	TXT: { label: "Value", placeholder: "v=spf1 include:_spf.example.com ~all" },
	NS: { label: "Nameserver", placeholder: "ns1.example.com" },
	SRV: {
		label: "Target",
		placeholder: "1 10 5269 talk.example.com",
		hint: "Priority, weight, port, then target.",
	},
	CAA: {
		label: "Value",
		placeholder: '0 issue "letsencrypt.org"',
		hint: "Flags, tag, then the quoted value.",
	},
	PTR: { label: "Target", placeholder: "host.example.com" },
};

const structuredValuePatterns: Partial<Record<RecordType, RegExp>> = {
	SRV: /^\d+\s+\d+\s+\d+\s+\S+$/,
	CAA: /^\d+\s+\S+\s+.+$/,
};

const DnsRecordSchema = z
	.object({
		type: z.enum(DNS_RECORD_TYPES),
		name: z.string().min(1, { message: "Name is required" }),
		content: z.string().min(1, { message: "Content is required" }),
		ttl: z.string(),
		proxied: z.boolean(),
	})
	.superRefine((data, ctx) => {
		const values = data.content
			.split("\n")
			.map((value) => value.trim())
			.filter(Boolean);
		if (!values.length) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["content"],
				message: "Content is required",
			});
			return;
		}
		const pattern = structuredValuePatterns[data.type];
		if (pattern && !values.every((value) => pattern.test(value))) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["content"],
				message: `Expected ${valueFields[data.type].placeholder}`,
			});
		}
	});

type DnsRecordForm = z.infer<typeof DnsRecordSchema>;

export interface DnsRecordValue {
	id: string;
	type: string;
	name: string;
	content: string;
	ttl: number;
	proxied?: boolean;
}

interface Props {
	dnsProviderId: string;
	zoneId: string;
	zoneName: string;
	record: DnsRecordValue | null;
	onClose: () => void;
	visible?: boolean;
}

export const DnsRecordPanel = ({
	dnsProviderId,
	zoneId,
	zoneName,
	record,
	onClose,
	visible = true,
}: Props) => {
	const utils = api.useUtils();
	const createRecord = api.dnsProvider.createRecord.useMutation();
	const updateRecord = api.dnsProvider.updateRecord.useMutation();
	const { mutateAsync, isPending, error, isError } = record
		? updateRecord
		: createRecord;

	const { data: provider } = api.dnsProvider.one.useQuery({ dnsProviderId });
	const { data: servers } = api.server.all.useQuery();
	const { data: panelPublicIp } = api.server.publicIp.useQuery();
	const { data: panelStoredIp } = api.settings.getIp.useQuery();

	const panelIp = panelPublicIp || panelStoredIp;
	const ipSuggestions = [
		...(panelIp ? [{ ip: panelIp, label: "This openhost server" }] : []),
		...(servers ?? []).map((server) => ({
			ip: server.ipAddress,
			label: server.name,
		})),
	].filter(
		(suggestion, index, all) =>
			!!suggestion.ip && all.findIndex((s) => s.ip === suggestion.ip) === index,
	);
	const ipOptions = ipSuggestions.map((suggestion) => ({
		value: suggestion.ip,
		label: suggestion.label,
		labelTag: suggestion.ip,
	}));

	const form = useForm<DnsRecordForm>({
		defaultValues: record
			? {
					type: (DNS_RECORD_TYPES.includes(record.type as RecordType)
						? record.type
						: "A") as RecordType,
					name: record.name,
					content: record.content,
					ttl: record.ttl && record.ttl !== 1 ? String(record.ttl) : "",
					proxied: record.proxied ?? false,
				}
			: { type: "A", name: "", content: "", ttl: "", proxied: false },
		resolver: zodResolver(DnsRecordSchema),
	});

	const type = form.watch("type");
	const proxied = form.watch("proxied");
	const content = form.watch("content");
	const canProxy =
		provider?.providerType === "cloudflare" && PROXIABLE_TYPES.includes(type);
	const supportsMultipleValues = provider?.providerType === "route53";
	const usesAutomaticTtl = canProxy && proxied;

	const onSubmit = form.handleSubmit(async (data) => {
		const name = data.name.trim() === "@" ? zoneName : data.name;
		const isProxied = canProxy && data.proxied;
		const payload = {
			dnsProviderId,
			zoneId,
			type: data.type,
			name,
			content: data.content,
			ttl: !isProxied && data.ttl ? Number(data.ttl) : undefined,
			...(canProxy && { proxied: data.proxied }),
			...(record && { recordId: record.id }),
		};
		await mutateAsync(payload as any)
			.then(() => {
				notify("success", {
					header: record
						? `Updated ${data.type} record ${name}`
						: `Created ${data.type} record ${name}`,
				});
				utils.dnsProvider.listRecords.invalidate({ dnsProviderId, zoneId });
				onClose();
			})
			.catch(() => {});
	});

	const contentHint = [
		valueFields[type].hint,
		supportsMultipleValues &&
			"One value per line: every line belongs to the same record set.",
	]
		.filter(Boolean)
		.join(" ");

	return (
		<Modal
			visible={visible}
			onDismiss={onClose}
			header={record ? "Edit record" : "Create record"}
			footer={
				<ModalFooter
					onCancel={onClose}
					primaryLabel={record ? "Save changes" : "Create record"}
					onPrimary={() => void onSubmit()}
					loading={isPending}
				/>
			}
		>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void onSubmit();
				}}
			>
				<SpaceBetween size="l">
					{isError && (
						<Alert type="error" header="Couldn't save the record">
							{error?.message}
						</Alert>
					)}
					<RhfSelect
						control={form.control}
						name="type"
						label="Type"
						options={DNS_RECORD_TYPES.map((recordType) => ({
							value: recordType,
							label: recordType,
						}))}
					/>
					<RhfInput
						control={form.control}
						name="name"
						label="Name"
						description={zoneName ? `Zone: ${zoneName}` : undefined}
						constraintText={
							<>
								Use <code>@</code> for the root domain.
							</>
						}
						placeholder="app.example.com"
					/>
					{type === "A" && ipOptions.length > 0 && (
						<FormField
							label={
								<span>
									Fill from server <i>- optional</i>
								</span>
							}
						>
							<Select
								selectedOption={
									ipOptions.find((option) => option.value === content) ?? null
								}
								onChange={({ detail }) =>
									form.setValue("content", detail.selectedOption.value ?? "", {
										shouldValidate: true,
									})
								}
								options={ipOptions}
								placeholder="Choose a server"
							/>
						</FormField>
					)}
					{supportsMultipleValues ? (
						<RhfTextarea
							control={form.control}
							name="content"
							label={valueFields[type].label}
							constraintText={contentHint || undefined}
							placeholder={valueFields[type].placeholder}
							rows={3}
						/>
					) : (
						<RhfInput
							control={form.control}
							name="content"
							label={valueFields[type].label}
							constraintText={contentHint || undefined}
							placeholder={valueFields[type].placeholder}
						/>
					)}
					{canProxy && (
						<RhfCustom
							control={form.control}
							name="proxied"
							label="Proxy status"
							description={
								proxied
									? "Traffic runs through Cloudflare and the origin IP stays hidden."
									: "Cloudflare only answers the DNS query; traffic reaches the origin directly."
							}
							render={({ value, onChange }) => (
								<SegmentedControl
									selectedId={value ? "proxied" : "dns-only"}
									onChange={({ detail }) =>
										onChange(detail.selectedId === "proxied")
									}
									label="Proxy status"
									options={[
										{
											id: "dns-only",
											text: "DNS only",
											iconSvg: <CloudOff />,
										},
										{ id: "proxied", text: "Proxied", iconSvg: <Cloud /> },
									]}
								/>
							)}
						/>
					)}
					<RhfInput
						control={form.control}
						name="ttl"
						label="TTL"
						optional
						inputMode="numeric"
						placeholder="Auto"
						disabled={usesAutomaticTtl}
						constraintText={
							usesAutomaticTtl
								? "Proxied records always use automatic TTL."
								: "In seconds. Leave empty for the provider's default."
						}
					/>
				</SpaceBetween>
			</form>
		</Modal>
	);
};
