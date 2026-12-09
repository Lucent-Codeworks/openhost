import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Form from "@cloudscape-design/components/form";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs, {
	type KeyValuePairsProps,
} from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { RhfInput } from "~/components/kit/rhf";
import { UpdateDatabasePassword } from "~/components/shared/update-database-password";
import { api } from "~/utils/api";

export const CopyValue = ({ value }: { value?: string | null }) =>
	value ? (
		<CopyToClipboard
			variant="inline"
			textToCopy={value}
			copySuccessText="Copied"
			copyErrorText="Couldn't copy"
		/>
	) : (
		"-"
	);

export const SecretValue = ({ value }: { value?: string | null }) => {
	const [shown, setShown] = useState(false);
	if (!value) return "-";
	return (
		<SpaceBetween direction="horizontal" size="xs" alignItems="center">
			<Box variant="code">{shown ? value : "•".repeat(12)}</Box>
			<Button variant="inline-link" onClick={() => setShown((s) => !s)}>
				{shown ? "Hide" : "Show"}
			</Button>
			<CopyToClipboard
				variant="icon"
				textToCopy={value}
				copySuccessText="Copied"
				copyErrorText="Couldn't copy"
			/>
		</SpaceBetween>
	);
};

export const PasswordValue = ({
	value,
	label = "Password",
	onUpdate,
}: {
	value?: string | null;
	label?: string;
	onUpdate: (password: string) => Promise<unknown>;
}) => (
	<SpaceBetween size="xs">
		<SecretValue value={value} />
		<UpdateDatabasePassword
			label={label}
			onUpdatePassword={async (password) => {
				await onUpdate(password);
				notify("success", { header: `${label} updated` });
			}}
		/>
	</SpaceBetween>
);

export const InternalCredentials = ({
	items,
}: {
	items: KeyValuePairsProps.Item[];
}) => (
	<Container
		header={
			<Header
				variant="h2"
				description="Use these to connect from other services on the same server."
			>
				Internal credentials
			</Header>
		}
	>
		<KeyValuePairs columns={3} items={items} />
	</Container>
);

export interface ExternalPort {
	name: string;
	label: string;
	placeholder: string;
	saved?: number | null;
	urlLabel?: string;
	url?: (host: string, port: number | string) => string;
}

const parsePort = (raw: string): number | null | "invalid" => {
	if (raw.trim() === "") return null;
	const port = Number(raw);
	if (!Number.isInteger(port) || port < 0 || port > 65535) return "invalid";
	return port;
};

export const ExternalCredentials = ({
	ports,
	serverId,
	serverIp,
	onSave,
}: {
	ports: ExternalPort[];
	serverId?: string | null;
	serverIp?: string | null;
	onSave: (values: Record<string, number | null>) => Promise<unknown>;
}) => {
	const onFollow = useFollow();
	const { data: settingsIp } = api.settings.getIp.useQuery();
	const host = serverIp || settingsIp;
	const [saving, setSaving] = useState(false);
	const savedKey = ports.map((p) => p.saved ?? "").join(",");
	const defaults = () =>
		Object.fromEntries(ports.map((p) => [p.name, p.saved?.toString() ?? ""]));
	const form = useForm<Record<string, string>>({ defaultValues: defaults() });

	useEffect(() => {
		form.reset(defaults());
	}, [savedKey]);

	const watched = form.watch();

	const submit = async (values: Record<string, string>) => {
		const parsed: Record<string, number | null> = {};
		for (const p of ports) {
			const port = parsePort(values[p.name] ?? "");
			if (port === "invalid") {
				form.setError(p.name, { message: "Enter a port from 0 to 65535." });
				return;
			}
			parsed[p.name] = port;
		}
		setSaving(true);
		try {
			await onSave(parsed);
			notify("success", { header: "External ports saved" });
		} catch (error) {
			notify("error", {
				header: "Couldn't save the external ports",
				content: error instanceof Error ? error.message : undefined,
			});
		} finally {
			setSaving(false);
		}
	};

	const urls = ports.filter((p) => p.url && p.saved);

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Set a port to make the database reachable from the internet. The port must not be used by another application or database."
				>
					External credentials
				</Header>
			}
		>
			<Form
				actions={
					<Button
						variant="primary"
						loading={saving}
						onClick={() => form.handleSubmit(submit)()}
					>
						Save
					</Button>
				}
			>
				<SpaceBetween size="l">
					{!host && (
						<Alert type="warning">
							Set {serverId ? "the remote server's" : "this server's"} IP
							address in{" "}
							<Link href="/dashboard/settings/server" onFollow={onFollow}>
								server settings
							</Link>{" "}
							so the external connection URL is correct.
						</Alert>
					)}
					<ColumnLayout columns={Math.min(ports.length, 3)}>
						{ports.map((p) => (
							<RhfInput
								key={p.name}
								control={form.control}
								name={p.name}
								label={p.label}
								placeholder={p.placeholder}
								inputMode="numeric"
								optional
							/>
						))}
					</ColumnLayout>
					{urls.length > 0 && host && (
						<KeyValuePairs
							columns={1}
							items={urls.map((p) => ({
								label: p.urlLabel ?? "External connection URL",
								value: (
									<SecretValue
										value={p.url?.(host, watched[p.name] || p.saved || "")}
									/>
								),
							}))}
						/>
					)}
				</SpaceBetween>
			</Form>
		</Container>
	);
};
