import Autosuggest from "@cloudscape-design/components/autosuggest";
import FormField from "@cloudscape-design/components/form-field";
import debounce from "lodash/debounce";
import { useMemo, useState } from "react";
import {
	type Control,
	Controller,
	type FieldPath,
	type FieldValues,
} from "react-hook-form";
import { api } from "~/utils/api";

export const formatBytes = (bytes: number): string => {
	if (bytes === 0) return "0 Bytes";
	const k = 1024;
	const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
	const i = Math.floor(Math.log(bytes) / Math.log(k));
	return `${Number.parseFloat((bytes / k ** i).toFixed(2))} ${sizes[i]}`;
};

/** Searches a destination's backup files; picking a folder drills into it. */
export const BackupFileField = <T extends FieldValues>({
	control,
	name,
	destinationId,
	serverId,
	enabled,
}: {
	control: Control<T>;
	name: FieldPath<T>;
	destinationId: string;
	serverId?: string | null;
	enabled: boolean;
}) => {
	const [search, setSearch] = useState("");
	const debouncedSearch = useMemo(() => debounce(setSearch, 350), []);
	const { data: files = [], isFetching } = api.backup.listBackupFiles.useQuery(
		{ destinationId, search, serverId: serverId ?? "" },
		{ enabled: enabled && !!destinationId },
	);

	return (
		<Controller
			control={control}
			name={name}
			render={({ field, fieldState }) => (
				<FormField
					label="Backup file"
					description="Type to search. Pick a folder to look inside it."
					errorText={fieldState.error?.message}
				>
					<Autosuggest
						value={field.value ?? ""}
						onChange={({ detail }) => {
							field.onChange(detail.value);
							debouncedSearch(detail.value);
						}}
						onSelect={({ detail }) => {
							const file = files.find((f) => f.Path === detail.value);
							const next = file?.IsDir ? `${detail.value}/` : detail.value;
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
	);
};
