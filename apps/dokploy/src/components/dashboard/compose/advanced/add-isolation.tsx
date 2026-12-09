import Alert from "@cloudscape-design/components/alert";
import Badge from "@cloudscape-design/components/badge";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Toggle from "@cloudscape-design/components/toggle";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";

interface Props {
	composeId: string;
}

export const IsolatedDeploymentTab = ({ composeId }: Props) => {
	const utils = api.useUtils();
	const { data, refetch } = api.compose.one.useQuery(
		{ composeId },
		{ enabled: !!composeId },
	);
	const { mutateAsync: updateCompose, isPending: isSaving } =
		api.compose.update.useMutation();
	const {
		mutateAsync: preview,
		isPending: isPreviewLoading,
		error,
	} = api.compose.isolatedDeployment.useMutation();
	const [enabled, setEnabled] = useState(false);
	const [previewVisible, setPreviewVisible] = useState(false);
	const [compose, setCompose] = useState("");

	useEffect(() => {
		if (data) setEnabled(data.isolatedDeployment || false);
	}, [data]);

	const onSave = async () => {
		await updateCompose({ composeId, isolatedDeployment: enabled })
			.then(async () => {
				await refetch();
				notify("success", { header: "Compose service updated" });
			})
			.catch(() =>
				notify("error", { header: "Error updating the compose service" }),
			);
	};

	const generatePreview = async () => {
		setPreviewVisible(true);
		try {
			const result = await preview({ composeId, suffix: data?.appName || "" });
			await utils.project.all.invalidate();
			setCompose(result);
		} catch {
			notify("error", { header: "Error generating the preview" });
			setPreviewVisible(false);
		}
	};

	return (
		<Container
			header={
				<Header
					variant="h2"
					info={<Badge color="severity-medium">Deprecated</Badge>}
					description="Prefixes every resource and gives the deployment its own network, named after the compose service, so several copies of the same template don't conflict. Only Docker networks are isolated."
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<Button loading={isPreviewLoading} onClick={generatePreview}>
								Preview compose
							</Button>
							<Button variant="primary" loading={isSaving} onClick={onSave}>
								Save
							</Button>
						</SpaceBetween>
					}
				>
					Isolated deployment
				</Header>
			}
		>
			<SpaceBetween size="m">
				<Alert type="warning">
					Isolated deployment is deprecated. Use Networks above to attach
					networks per service and detach them from dokploy-network. That is
					declarative and doesn't break on restarts.
				</Alert>
				{error && <Alert type="error">{error.message}</Alert>}
				<Toggle
					checked={enabled}
					onChange={({ detail }) => setEnabled(detail.checked)}
				>
					Enable isolated deployment
				</Toggle>
			</SpaceBetween>
			<Modal
				visible={previewVisible}
				onDismiss={() => setPreviewVisible(false)}
				size="max"
				header="Isolated deployment preview"
				footer={
					<ModalFooter
						onCancel={() => setPreviewVisible(false)}
						cancelLabel="Close"
					/>
				}
			>
				{isPreviewLoading ? (
					<StatusIndicator type="loading">
						Generating the preview
					</StatusIndicator>
				) : (
					<CodeEditor
						value={compose}
						language="yaml"
						readOnly
						wrapperClassName="h-[60vh] font-mono"
					/>
				)}
			</Modal>
		</Container>
	);
};
