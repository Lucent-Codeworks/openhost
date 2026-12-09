import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import { CodeEditor } from "~/components/shared/code-editor";
import { useEnvCompletionSource } from "~/components/shared/env-autocomplete";
import { api } from "~/utils/api";
import { notify } from "../notify";

export const ProjectEnvModal = ({
	projectId,
	onDismiss,
}: {
	projectId: string | null;
	onDismiss: () => void;
}) => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canWrite = permissions?.projectEnvVars.write ?? false;
	const update = api.project.update.useMutation();
	const { data: project } = api.project.one.useQuery(
		{ projectId: projectId ?? "" },
		{ enabled: !!projectId },
	);
	const completionSource = useEnvCompletionSource({
		includeShared: false,
		projectId: projectId ?? "",
	});
	const [env, setEnv] = useState("");

	useEffect(() => {
		if (projectId && project) setEnv(project.env ?? "");
	}, [projectId, project]);

	const save = async () => {
		if (!projectId || !canWrite || update.isPending) return;
		try {
			await update.mutateAsync({ projectId, env });
			await Promise.all([
				utils.project.all.invalidate(),
				utils.project.one.invalidate({ projectId }),
			]);
			notify("success", { header: "Saved project environment variables" });
			onDismiss();
		} catch {
			// The mutation error is shown in the modal.
		}
	};

	useEffect(() => {
		if (!projectId) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if ((event.ctrlKey || event.metaKey) && event.code === "KeyS") {
				event.preventDefault();
				void save();
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	});

	return (
		<Modal
			visible={!!projectId}
			onDismiss={onDismiss}
			size="large"
			header={`Environment variables · ${project?.name ?? "Project"}`}
			footer={
				<Box float="right">
					<SpaceBetween direction="horizontal" size="xs">
						<Button variant="link" onClick={onDismiss}>
							{canWrite ? "Cancel" : "Close"}
						</Button>
						{canWrite && (
							<Button
								variant="primary"
								loading={update.isPending}
								onClick={() => void save()}
							>
								Save
							</Button>
						)}
					</SpaceBetween>
				</Box>
			}
		>
			<SpaceBetween size="m">
				{update.error && (
					<Alert type="error" header="Couldn't save the variables">
						{update.error.message}
					</Alert>
				)}
				<FormField
					label="Variables"
					description={
						<>
							Available to every service in this project. Reference one from a
							service as <code>{"${{project.DATABASE_URL}}"}</code>.
						</>
					}
					constraintText={canWrite ? "Ctrl+S saves." : "Read only."}
					stretch
				>
					<CodeEditor
						value={env}
						onChange={(value) => setEnv(value ?? "")}
						completionSource={completionSource}
						lineWrapping
						language="properties"
						readOnly={!canWrite}
						wrapperClassName="h-[28rem] font-mono"
						placeholder={"NODE_ENV=production\nPORT=3000"}
					/>
				</FormField>
			</SpaceBetween>
		</Modal>
	);
};
