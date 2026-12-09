import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";

interface Props {
	composeId: string;
}

export const FreshVolumes = ({ composeId }: Props) => {
	const navigate = useNavigate();
	const [visible, setVisible] = useState(false);
	const [confirmation, setConfirmation] = useState("");
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canDeploy = permissions?.deployment.create ?? false;
	const { data, refetch } = api.compose.one.useQuery(
		{ composeId },
		{ enabled: !!composeId },
	);
	const { mutateAsync: deploy, isPending } = api.compose.deploy.useMutation();

	const expectedName = `${data?.name}/${data?.appName}`;
	const isRunning = data?.composeStatus === "running";

	const close = () => {
		setVisible(false);
		setConfirmation("");
	};

	const onConfirm = async () => {
		await deploy({ composeId, freshVolumes: true })
			.then(() => {
				notify("success", { header: "Deploying with fresh volumes" });
				close();
				refetch();
				navigate({
					to: "/dashboard/project/$projectId/environment/$environmentId/services/compose/$composeId",
					params: {
						projectId: data?.environment.projectId ?? "",
						environmentId: data?.environmentId ?? "",
						composeId,
					},
					search: { tab: "deployments" },
				});
			})
			.catch((err) =>
				notify("error", {
					header: "Couldn't deploy the compose service",
					content: err.message,
				}),
			);
	};

	if (!canDeploy || data?.composeType !== "docker-compose") return null;

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Permanently wipes every volume of this compose service and redeploys it from a clean state. Databases, uploads and caches are lost."
					actions={
						<Button onClick={() => setVisible(true)}>
							Deploy with fresh volumes
						</Button>
					}
				>
					Danger zone
				</Header>
			}
		>
			<Modal
				visible={visible}
				onDismiss={close}
				header="Deploy with fresh volumes?"
				footer={
					<ModalFooter
						onCancel={close}
						primaryLabel="Wipe volumes and deploy"
						onPrimary={onConfirm}
						loading={isPending}
						disabled={isRunning || confirmation !== expectedName}
					/>
				}
			>
				<SpaceBetween size="m">
					<Box variant="p">This will:</Box>
					<ul className="list-disc pl-5">
						<li>Stop the compose service</li>
						<li>Delete all its volumes and their data</li>
						<li>Redeploy it with empty volumes</li>
					</ul>
					<Box variant="p" fontWeight="bold">
						You can't undo this.
					</Box>
					{isRunning && (
						<Alert type="warning">
							A deployment is running. Wait for it to finish, then try again.
						</Alert>
					)}
					<FormField
						label={
							<>
								To confirm, type{" "}
								<CopyToClipboard
									variant="inline"
									textToCopy={expectedName}
									copySuccessText="Copied. Be careful!"
									copyErrorText="Couldn't copy"
								/>
							</>
						}
						stretch
					>
						<Input
							value={confirmation}
							onChange={({ detail }) => setConfirmation(detail.value)}
							placeholder={expectedName}
							autoComplete={false}
							ariaLabel={`Type ${expectedName} to confirm`}
						/>
					</FormField>
				</SpaceBetween>
			</Modal>
		</Container>
	);
};
