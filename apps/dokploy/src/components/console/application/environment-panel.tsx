import { Eye, EyeOff, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { CodeEditor } from "~/components/shared/code-editor";
import { useEnvCompletionSource } from "~/components/shared/env-autocomplete";
import { VaultImportDialog } from "~/components/shared/vault-import-dialog";
import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { api, type RouterOutputs } from "~/utils/api";
import { Container, ContainerHeader } from "../container";
import { FilterBar } from "../filter-bar";
import { notify } from "../notify";
import { type ResourceColumn, ResourceTable } from "../resource-table";
import { type EnvEntry, parseEnv } from "./parse-env";

type Application = RouterOutputs["application"]["one"];
type Field = "env" | "buildArgs" | "buildSecrets";

const errorMessage = (error: unknown) =>
	error instanceof Error ? error.message : "Unknown error";

const MASK = "••••••••";

const SECTIONS: Record<
	Field,
	{
		title: string;
		noun: string;
		description: string;
		placeholder: string;
		dockerfileOnly: boolean;
	}
> = {
	env: {
		title: "Environment variables",
		noun: "variables",
		description: "Available to the running application.",
		placeholder: "NODE_ENV=production\nPORT=3000",
		dockerfileOnly: false,
	},
	buildArgs: {
		title: "Build arguments",
		noun: "build arguments",
		description:
			"Passed to the Dockerfile as ARG values, only while building. They can end up in image layers, so keep secrets out of them.",
		placeholder: "NODE_VERSION=22",
		dockerfileOnly: true,
	},
	buildSecrets: {
		title: "Build secrets",
		noun: "build secrets",
		description:
			"Mounted with RUN --mount=type=secret while building, and never stored in the image.",
		placeholder: "NPM_TOKEN=xyz",
		dockerfileOnly: true,
	},
};

const useSaveEnvironment = (application: Application) => {
	const utils = api.useUtils();
	const save = api.application.saveEnvironment.useMutation();
	const { applicationId } = application;
	return {
		isPending: save.isPending,
		// The endpoint replaces all four values at once, so the ones not being
		// edited are sent back as saved.
		save: async (
			patch: Partial<Record<Field, string>> & { createEnvFile?: boolean },
		) => {
			await save.mutateAsync({
				applicationId,
				env: application.env ?? "",
				buildArgs: application.buildArgs ?? "",
				buildSecrets: application.buildSecrets ?? "",
				createEnvFile: application.createEnvFile ?? true,
				...patch,
			});
			await utils.application.one.invalidate({ applicationId });
		},
	};
};

const EnvEditor = ({
	application,
	field,
	onDone,
}: {
	application: Application;
	field: Field;
	onDone: () => void;
}) => {
	const section = SECTIONS[field];
	const [value, setValue] = useState(application[field] ?? "");
	const { save, isPending } = useSaveEnvironment(application);
	const completionSource = useEnvCompletionSource({
		projectEnv: application.environment?.project?.env,
		environmentEnv: application.environment?.env,
		projectId: application.environment?.projectId,
		environmentId: application.environment?.environmentId,
	});

	const submit = async () => {
		try {
			await save({ [field]: value });
			notify("success", {
				header: `${section.title} saved`,
				content: "They apply from the next deployment.",
			});
			onDone();
		} catch (error) {
			notify("error", {
				header: `Couldn't save the ${section.noun}`,
				content: errorMessage(error),
			});
		}
	};

	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.code === "KeyS") {
				e.preventDefault();
				if (!isPending) void submit();
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	});

	return (
		<Container
			header={
				<ContainerHeader
					title={`Edit ${section.title.toLowerCase()}`}
					description="One KEY=value per line. Reference shared values with ${{project.NAME}} or ${{environment.NAME}}."
					actions={
						<VaultImportDialog
							projectId={application.environment?.projectId}
							environmentId={application.environment?.environmentId}
							currentEnv={value}
							onImport={setValue}
						/>
					}
				/>
			}
			footer={
				<div className="flex items-center justify-end gap-2">
					<span className="mr-auto text-xs text-muted-foreground">
						Ctrl+S to save
					</span>
					<Button variant="ghost" onClick={onDone} disabled={isPending}>
						Cancel
					</Button>
					<Button onClick={() => void submit()} isLoading={isPending}>
						Save changes
					</Button>
				</div>
			}
		>
			<CodeEditor
				aria-label={section.title}
				language="properties"
				value={value}
				onChange={setValue}
				completionSource={completionSource}
				lineWrapping
				placeholder={section.placeholder}
				className="h-96 font-mono"
				autoFocus
			/>
		</Container>
	);
};

const EnvSection = ({
	application,
	field,
	canEdit,
}: {
	application: Application;
	field: Field;
	canEdit: boolean;
}) => {
	const section = SECTIONS[field];
	const [editing, setEditing] = useState(false);
	const [revealed, setRevealed] = useState(false);
	const [query, setQuery] = useState("");

	if (editing) {
		return (
			<EnvEditor
				application={application}
				field={field}
				onDone={() => setEditing(false)}
			/>
		);
	}

	const entries = parseEnv(application[field] ?? "");
	const needle = query.trim().toLowerCase();
	const filtered = entries.filter((entry) =>
		entry.key.toLowerCase().includes(needle),
	);

	const columns: ResourceColumn<EnvEntry>[] = [
		{
			id: "key",
			header: "Key",
			isRowHeader: true,
			sortValue: (entry) => entry.key,
			cell: (entry) => (
				<code className="break-all font-mono text-xs">{entry.key}</code>
			),
		},
		{
			id: "value",
			header: "Value",
			cell: (entry) =>
				revealed ? (
					<code className="whitespace-pre-wrap break-all font-mono text-xs">
						{entry.value || (
							<span className="text-muted-foreground">Empty</span>
						)}
					</code>
				) : (
					<span aria-label="Hidden value" className="text-muted-foreground">
						{MASK}
					</span>
				),
		},
	];

	return (
		<Container
			disableContentPadding
			header={
				<ContainerHeader
					title={section.title}
					counter={entries.length}
					description={section.description}
					actions={
						<>
							<Button
								variant="outline"
								size="sm"
								onClick={() => setRevealed((r) => !r)}
								disabled={entries.length === 0}
								aria-pressed={revealed}
							>
								{revealed ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
								{revealed ? "Hide values" : "Show values"}
							</Button>
							{canEdit && (
								<Button
									variant="outline"
									size="sm"
									onClick={() => setEditing(true)}
								>
									<Pencil aria-hidden />
									Edit
								</Button>
							)}
						</>
					}
				/>
			}
		>
			<ResourceTable
				tableId={`application-${field}`}
				ariaLabel={section.title}
				items={filtered}
				columns={columns}
				getRowId={(entry) => `${entry.line}`}
				filter={
					entries.length > 0 ? (
						<FilterBar
							query={query}
							onQueryChange={setQuery}
							placeholder={`Find ${section.noun} by key`}
							matchCount={filtered.length}
							totalCount={entries.length}
							onClear={() => setQuery("")}
						/>
					) : undefined
				}
				empty={
					entries.length === 0 ? (
						<div className="flex flex-col items-center gap-1 py-6 text-sm">
							<span className="font-bold">No {section.noun}</span>
							{canEdit && (
								<Button
									variant="outline"
									size="sm"
									className="mt-2"
									onClick={() => setEditing(true)}
								>
									Add {section.noun}
								</Button>
							)}
						</div>
					) : (
						<div className="py-6 text-center text-sm text-muted-foreground">
							No {section.noun} match the filter.
						</div>
					)
				}
			/>
		</Container>
	);
};

const EnvFileOption = ({
	application,
	canEdit,
}: {
	application: Application;
	canEdit: boolean;
}) => {
	const { save, isPending } = useSaveEnvironment(application);
	const onChange = async (createEnvFile: boolean) => {
		try {
			await save({ createEnvFile });
		} catch (error) {
			notify("error", {
				header: "Couldn't update the .env file setting",
				content: errorMessage(error),
			});
		}
	};
	return (
		<Container>
			<div className="flex items-start gap-3">
				<Switch
					id="create-env-file"
					checked={application.createEnvFile ?? true}
					onCheckedChange={(on) => void onChange(on)}
					disabled={!canEdit || isPending}
					className="mt-0.5"
				/>
				<label htmlFor="create-env-file" className="text-sm">
					<span className="font-semibold">Write a .env file for the build</span>
					<span className="block text-muted-foreground">
						Puts the environment variables in a .env file next to the Dockerfile
						while building. Turn off if the build shouldn't see them.
					</span>
				</label>
			</div>
		</Container>
	);
};

export const EnvironmentPanel = ({
	application,
	canEdit,
}: {
	application: Application;
	canEdit: boolean;
}) => {
	const isDockerfile = application.buildType === "dockerfile";
	return (
		<div className="flex flex-col gap-4">
			{(Object.keys(SECTIONS) as Field[])
				.filter((field) => isDockerfile || !SECTIONS[field].dockerfileOnly)
				.map((field) => (
					<EnvSection
						key={field}
						application={application}
						field={field}
						canEdit={canEdit}
					/>
				))}
			{isDockerfile && (
				<EnvFileOption application={application} canEdit={canEdit} />
			)}
		</div>
	);
};
