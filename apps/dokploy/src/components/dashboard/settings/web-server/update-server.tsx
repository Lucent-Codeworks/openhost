import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import type { IUpdateData } from "@dokploy/server/index";
import { type ReactNode, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";
import { ToggleAutoCheckUpdates } from "./toggle-auto-check-updates";
import { UpdateWebServer } from "./update-webserver";

interface Props {
	updateData?: IUpdateData;
	children?: ReactNode;
	isOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const UpdateServer = ({
	updateData,
	children,
	isOpen: isOpenProp,
	onOpenChange: onOpenChangeProp,
}: Props) => {
	const [hasCheckedUpdate, setHasCheckedUpdate] = useState(!!updateData);
	const [isUpdateAvailable, setIsUpdateAvailable] = useState(
		!!updateData?.updateAvailable,
	);
	const [latestVersion, setLatestVersion] = useState(
		updateData?.latestVersion ?? "",
	);
	const [isOpenInternal, setIsOpenInternal] = useState(false);
	// Updating runs in its own modal; this one closes first so they never stack.
	const [updating, setUpdating] = useState(false);

	const { mutateAsync: getUpdateData, isPending } =
		api.settings.getUpdateData.useMutation();
	const { data: version } = api.settings.getDokployVersion.useQuery();
	const { data: releaseTag } = api.settings.getReleaseTag.useQuery();

	const isOpen = isOpenInternal || !!isOpenProp;
	const onOpenChange = (open: boolean) => {
		setIsOpenInternal(open);
		onOpenChangeProp?.(open);
	};

	const handleCheckUpdates = async () => {
		try {
			const data = await getUpdateData();
			setHasCheckedUpdate(true);
			setIsUpdateAvailable(data.updateAvailable);
			setLatestVersion(data.latestVersion || "");
			if (data.updateAvailable) {
				notify("success", {
					header: "New version available",
					content: data.latestVersion,
				});
			} else {
				notify("info", { header: "No updates available" });
			}
		} catch {
			setHasCheckedUpdate(true);
			setIsUpdateAvailable(false);
			notify("error", {
				header: "Couldn't check for updates",
				content: "Please try again.",
			});
		}
	};

	const channel =
		releaseTag === "canary" || releaseTag === "feature" ? releaseTag : null;

	return (
		<>
			{children ? (
				<Trigger onOpen={() => onOpenChange(true)}>{children}</Trigger>
			) : (
				<Button iconName="download" onClick={() => onOpenChange(true)}>
					{updateData ? "Update available" : "Check for updates"}
				</Button>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => onOpenChange(false)}
				header={
					<Header
						variant="h2"
						actions={
							version && (
								<Badge>
									{version}
									{channel ? ` (${channel})` : ""}
								</Badge>
							)
						}
					>
						Web server update
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => onOpenChange(false)}
						primaryLabel={isUpdateAvailable ? "Update server" : undefined}
						onPrimary={() => {
							onOpenChange(false);
							setUpdating(true);
						}}
						extra={
							!isUpdateAvailable && (
								<Button
									iconName="refresh"
									onClick={handleCheckUpdates}
									loading={isPending}
								>
									Check for updates
								</Button>
							)
						}
					/>
				}
			>
				<SpaceBetween size="l">
					{!hasCheckedUpdate && (
						<Box>
							Check for new openhost releases. Updating regularly keeps you on
							the latest features and security fixes.
						</Box>
					)}

					{hasCheckedUpdate && isPending && (
						<StatusIndicator type="loading">
							Checking Docker Hub for the latest version...
						</StatusIndicator>
					)}

					{hasCheckedUpdate && !isUpdateAvailable && !isPending && (
						<StatusIndicator type="success">
							You're on the latest version.
						</StatusIndicator>
					)}

					{isUpdateAvailable && latestVersion && (
						<>
							<AlertBlock
								type="success"
								header={`${latestVersion} is available`}
							>
								Update to get the latest features, or if you're hitting an issue
								the new version may fix.
							</AlertBlock>
							<Box>
								Review the{" "}
								<Link
									external
									href="https://github.com/Lucent-Codeworks/openhost/releases"
								>
									release notes
								</Link>{" "}
								for breaking changes before updating.
							</Box>
						</>
					)}

					<ToggleAutoCheckUpdates disabled={isPending} />
				</SpaceBetween>
			</Modal>
			<UpdateWebServer open={updating} onOpenChange={setUpdating} />
		</>
	);
};

export default UpdateServer;
