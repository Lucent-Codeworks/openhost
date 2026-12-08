import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import {
	AutofillDecoy,
	isPassphraseValid,
	MIN_PASSPHRASE_LENGTH,
} from "~/components/dashboard/project/export-import/passphrase-fields";
import type { ProjectListItem } from "~/components/dashboard/projects/project-actions";
import { generateRandomPassword } from "~/lib/password-utils";
import { api } from "~/utils/api";
import { notify } from "../notify";

const SERVICE_KINDS = [
	["applications", "applicationId", "application"],
	["compose", "composeId", "compose"],
	["postgres", "postgresId", "postgres"],
	["mysql", "mysqlId", "mysql"],
	["mariadb", "mariadbId", "mariadb"],
	["mongo", "mongoId", "mongo"],
	["redis", "redisId", "redis"],
	["libsql", "libsqlId", "libsql"],
] as const;

type Environment = ProjectListItem["environments"][number];

const servicesOf = (env: Environment) =>
	SERVICE_KINDS.flatMap(([key, idField, label]) =>
		(env[key] as Record<string, unknown>[]).map((service) => ({
			id: service[idField] as string,
			name: service.name as string,
			label,
		})),
	).sort((a, b) => a.name.localeCompare(b.name));

const download = (filename: string, content: string) => {
	const url = URL.createObjectURL(
		new Blob([content], { type: "application/json" }),
	);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();
	URL.revokeObjectURL(url);
};

// Password managers would otherwise offer to save the passphrase as a login.
const NO_AUTOFILL = { "data-1p-ignore": "true", "data-lpignore": "true" };

export const ExportProjectModal = ({
	project,
	onDismiss,
}: {
	project: ProjectListItem | null;
	onDismiss: () => void;
}) => {
	const exportMutation = api.projectExportImport.export.useMutation();
	const [selected, setSelected] = useState<Set<string>>(new Set());
	const [passphrase, setPassphrase] = useState("");
	const [confirm, setConfirm] = useState("");

	useEffect(() => {
		if (!project) return;
		setSelected(
			new Set(
				project.environments.flatMap((env) => servicesOf(env).map((s) => s.id)),
			),
		);
		setPassphrase("");
		setConfirm("");
	}, [project]);

	const toggle = (ids: string[], checked: boolean) => {
		const next = new Set(selected);
		for (const id of ids) {
			if (checked) next.add(id);
			else next.delete(id);
		}
		setSelected(next);
	};

	const onExport = async () => {
		if (!project) return;
		try {
			const { filename, content } = await exportMutation.mutateAsync({
				projectId: project.projectId,
				serviceIds: [...selected],
				passphrase,
			});
			download(filename, content);
			notify("success", { header: `Exported ${project.name}` });
			onDismiss();
		} catch (error) {
			notify("error", {
				header: "Export failed",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	const tooShort =
		passphrase.length > 0 && passphrase.length < MIN_PASSPHRASE_LENGTH;
	const mismatch = confirm.length > 0 && confirm !== passphrase;

	return (
		<Modal
			visible={!!project}
			onDismiss={onDismiss}
			size="large"
			header={`Export ${project?.name ?? "project"}`}
			footer={
				<Box float="right">
					<SpaceBetween direction="horizontal" size="xs">
						<Button variant="link" onClick={onDismiss}>
							Cancel
						</Button>
						<Button
							variant="primary"
							loading={exportMutation.isPending}
							disabled={
								selected.size === 0 || !isPassphraseValid(passphrase, confirm)
							}
							onClick={() => void onExport()}
						>
							Export
						</Button>
					</SpaceBetween>
				</Box>
			}
		>
			<SpaceBetween size="l">
				<Box color="text-body-secondary">
					Download the selected services' configuration as an encrypted file you
					can import into another openhost instance.
				</Box>
				<FormField label="Services to export" stretch>
					<SpaceBetween size="s">
						{project?.environments.map((env) => {
							const services = servicesOf(env);
							const ids = services.map((s) => s.id);
							const count = ids.filter((id) => selected.has(id)).length;
							return (
								<Container key={env.environmentId} variant="stacked">
									<Checkbox
										checked={ids.length > 0 && count === ids.length}
										indeterminate={count > 0 && count < ids.length}
										disabled={ids.length === 0}
										onChange={({ detail }) => toggle(ids, detail.checked)}
									>
										<b>{env.name}</b>
										{ids.length === 0 && " (no services)"}
									</Checkbox>
									<div className="mt-2 ml-6 flex flex-col gap-1">
										{services.map((service) => (
											<Checkbox
												key={service.id}
												checked={selected.has(service.id)}
												onChange={({ detail }) =>
													toggle([service.id], detail.checked)
												}
												description={service.label}
											>
												{service.name}
											</Checkbox>
										))}
									</div>
								</Container>
							);
						})}
					</SpaceBetween>
				</FormField>
				<Alert type="info">
					Environment variables and credentials are included, encrypted with the
					passphrase. Volume and database data, backups, deployments and shared
					resources (servers, registries, Git providers, destinations) aren't.
				</Alert>
				<AutofillDecoy />
				<FormField
					label="Passphrase"
					constraintText={`At least ${MIN_PASSPHRASE_LENGTH} characters. You'll need it to import the file.`}
					errorText={
						tooShort
							? `Use at least ${MIN_PASSPHRASE_LENGTH} characters.`
							: undefined
					}
					secondaryControl={
						<SpaceBetween direction="horizontal" size="xs">
							<Button
								onClick={() => {
									const generated = generateRandomPassword(24);
									setPassphrase(generated);
									setConfirm(generated);
								}}
							>
								Generate
							</Button>
							<CopyToClipboard
								variant="button"
								textToCopy={passphrase}
								copyButtonText="Copy"
								copySuccessText="Passphrase copied"
								copyErrorText="Couldn't copy the passphrase"
								disabled={!passphrase}
							/>
						</SpaceBetween>
					}
				>
					<Input
						type="password"
						autoComplete={false}
						value={passphrase}
						onChange={({ detail }) => setPassphrase(detail.value)}
						nativeInputAttributes={NO_AUTOFILL}
					/>
				</FormField>
				<FormField
					label="Confirm passphrase"
					errorText={mismatch ? "The passphrases don't match." : undefined}
				>
					<Input
						type="password"
						autoComplete={false}
						value={confirm}
						onChange={({ detail }) => setConfirm(detail.value)}
						nativeInputAttributes={NO_AUTOFILL}
					/>
				</FormField>
			</SpaceBetween>
		</Modal>
	);
};
