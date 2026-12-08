import Alert from "@cloudscape-design/components/alert";
import Autosuggest from "@cloudscape-design/components/autosuggest";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import debounce from "lodash/debounce";
import { type ReactNode, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";
import { formatBytes } from "../../database/backups/restore-backup";
import { type LogLine, parseLogs } from "../../docker/logs/utils";
import { VirtualLogList } from "../../docker/logs/virtual-log-list";

interface Props {
	id: string;
	type: "application" | "compose";
	serverId?: string;
	/** Replaces the default button, e.g. with a menu item. */
	trigger?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

const schema = z.object({
	destinationId: z.string().min(1, { message: "Destination is required" }),
	backupFile: z.string().min(1, { message: "Backup file is required" }),
	volumeName: z.string().min(1, { message: "Volume name is required" }),
});

type FormValues = z.infer<typeof schema>;

export const RestoreVolumeBackups = ({
	id,
	type,
	serverId,
	trigger,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const [search, setSearch] = useState("");
	const [logs, setLogs] = useState<LogLine[]>([]);
	const [isRestoring, setIsRestoring] = useState(false);

	const form = useForm<FormValues>({
		defaultValues: { destinationId: "", backupFile: "", volumeName: "" },
		resolver: zodResolver(schema),
	});
	const [destinationId, volumeName, backupFile] = useWatch({
		control: form.control,
		name: ["destinationId", "volumeName", "backupFile"],
	});

	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
		if (!next) {
			setLogs([]);
			setIsRestoring(false);
		}
	};

	const debouncedSearch = useMemo(() => debounce(setSearch, 350), []);
	const { data: destinations = [] } = api.destination.all.useQuery(undefined, {
		enabled: visible,
	});
	const { data: files = [], isFetching } = api.backup.listBackupFiles.useQuery(
		{ destinationId, search, serverId: serverId ?? "" },
		{ enabled: visible && !!destinationId },
	);
	const ensureVerified = api.sensitiveAction.ensureVerified.useMutation();

	api.volumeBackups.restoreVolumeBackupWithLogs.useSubscription(
		{
			id,
			serviceType: type,
			serverId,
			destinationId,
			volumeName,
			backupFileName: backupFile,
		},
		{
			enabled: isRestoring,
			onData(log) {
				if (log === "Restore completed successfully!") setIsRestoring(false);
				setLogs((prev) => [...prev, ...parseLogs(log)]);
			},
			onError(error) {
				console.error("Restore logs error:", error);
				setIsRestoring(false);
			},
		},
	);

	const onSubmit = form.handleSubmit(async () => {
		try {
			await ensureVerified.mutateAsync();
		} catch (error) {
			notify("error", {
				header: "Restore cancelled",
				content: error instanceof Error ? error.message : undefined,
			});
			return;
		}
		setLogs([]);
		setIsRestoring(true);
	});

	const destinationOptions = destinations.map((d) => ({
		label: d.name,
		value: d.destinationId,
	}));

	return (
		<>
			{trigger ? (
				<Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>
			) : (
				open === undefined && (
					<Button onClick={() => setVisible(true)}>Restore</Button>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size={logs.length > 0 ? "large" : "medium"}
				header="Restore volume backup"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						cancelLabel={logs.length > 0 ? "Close" : "Cancel"}
						primaryLabel="Restore"
						onPrimary={onSubmit}
						loading={isRestoring || ensureVerified.isPending}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						onSubmit();
					}}
				>
					<SpaceBetween size="m">
						<Alert type="info">
							Make sure no other container is using the volume.
						</Alert>
						<Controller
							control={form.control}
							name="destinationId"
							render={({ field, fieldState }) => (
								<FormField
									label="Destination"
									errorText={fieldState.error?.message}
								>
									<Select
										selectedOption={
											destinationOptions.find((o) => o.value === field.value) ??
											null
										}
										options={destinationOptions}
										filteringType="auto"
										placeholder="Choose a destination"
										empty="No destinations"
										invalid={!!fieldState.error}
										onChange={({ detail }) =>
											field.onChange(detail.selectedOption.value)
										}
									/>
								</FormField>
							)}
						/>
						<Controller
							control={form.control}
							name="backupFile"
							render={({ field, fieldState }) => (
								<FormField
									label="Backup file"
									description="Type to search. Pick a folder to look inside it."
									errorText={fieldState.error?.message}
								>
									<Autosuggest
										value={field.value}
										onChange={({ detail }) => {
											field.onChange(detail.value);
											debouncedSearch(detail.value);
										}}
										onSelect={({ detail }) => {
											const file = files.find((f) => f.Path === detail.value);
											const next = file?.IsDir
												? `${detail.value}/`
												: detail.value;
											field.onChange(next);
											setSearch(next);
										}}
										options={files.map((f) => ({
											value: f.Path,
											description: [
												formatBytes(f.Size),
												f.Hashes?.MD5 && `MD5 ${f.Hashes.MD5}`,
											]
												.filter(Boolean)
												.join(" · "),
											tags: [
												...(f.IsDir ? ["Folder"] : []),
												...(f.Path.endsWith(".bin") ? ["Encrypted"] : []),
											],
										}))}
										filteringType="manual"
										statusType={isFetching ? "loading" : "finished"}
										loadingText="Searching backups"
										placeholder={
											destinationId
												? "Search backup files"
												: "Choose a destination first"
										}
										disabled={!destinationId}
										empty="No backup files found"
										enteredTextLabel={(v) => `Use "${v}"`}
										invalid={!!fieldState.error}
									/>
								</FormField>
							)}
						/>
						<RhfInput
							control={form.control}
							name="volumeName"
							label="Volume name"
							description="The volume to restore into."
							placeholder="my-volume"
						/>
						{logs.length > 0 && (
							<VirtualLogList logs={logs} noTimestamp className="h-80" />
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
