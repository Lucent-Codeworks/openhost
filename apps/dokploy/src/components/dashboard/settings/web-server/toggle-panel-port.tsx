import Box from "@cloudscape-design/components/box";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { notify } from "~/components/console/notify";
import { AlertBlock } from "~/components/shared/alert-block";
import { DialogAction } from "~/components/shared/dialog-action";
import { useHealthCheckAfterMutation } from "~/hooks/use-health-check-after-mutation";
import { api } from "~/utils/api";

interface Props {
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const TogglePanelPort = ({ open, onOpenChange }: Props) => {
	const { data, refetch } = api.settings.getPanelPortStatus.useQuery();
	const { mutateAsync, isPending } = api.settings.togglePanelPort.useMutation();

	const { execute, isExecuting } = useHealthCheckAfterMutation({
		initialDelay: 5000,
		pollInterval: 3000,
		successMessage: data?.enabled ? "Port 3000 disabled" : "Port 3000 enabled",
		onSuccess: () => {
			refetch();
		},
	});

	const canDisable = !!data?.panelHost && data.accessedViaPanelHost;
	const blocked = data?.enabled && !canDisable;
	const panelUrl = <Box variant="code">http://&lt;server-ip&gt;:3000</Box>;

	return (
		<DialogAction
			open={open}
			onOpenChange={onOpenChange}
			title={data?.enabled ? "Disable port 3000" : "Enable port 3000"}
			confirmLabel={data?.enabled ? "Disable" : "Enable"}
			description={
				<SpaceBetween size="m">
					{data?.enabled ? (
						<>
							<Box>
								The panel will stop being reachable at {panelUrl} and will only
								be available through <b>{data.panelHost ?? "your domain"}</b>.
							</Box>
							{!data.panelHost && (
								<AlertBlock type="error">
									Configure a domain for the panel first.
								</AlertBlock>
							)}
							{data.panelHost && !data.accessedViaPanelHost && (
								<AlertBlock type="error">
									You must be accessing the panel through{" "}
									<b>{data.panelHost}</b> to disable port 3000.
								</AlertBlock>
							)}
						</>
					) : (
						<Box>The panel will be reachable again at {panelUrl}.</Box>
					)}
					<AlertBlock type="warning">
						The openhost service will restart, which takes a few seconds.
					</AlertBlock>
					{data?.enabled && (
						<SpaceBetween size="xs">
							<Box>
								If you lose access, run this on the server to re-enable the
								port:
							</Box>
							<CopyToClipboard
								variant="inline"
								textToCopy={data.recoveryCommand}
								copySuccessText="Command copied"
								copyErrorText="Couldn't copy the command"
							/>
						</SpaceBetween>
					)}
				</SpaceBetween>
			}
			onClick={async () => {
				try {
					await execute(() => mutateAsync({ enable: !data?.enabled }));
				} catch (error) {
					notify("error", {
						header: "Couldn't update port 3000",
						content: (error as Error)?.message,
					});
				}
			}}
			disabled={blocked || isPending || isExecuting}
		/>
	);
};
