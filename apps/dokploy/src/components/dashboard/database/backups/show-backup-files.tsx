import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import Popover from "@cloudscape-design/components/popover";
import Table from "@cloudscape-design/components/table";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";
import { formatBytes } from "./backup-file-field";

interface Props {
	backupId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const ShowBackupFiles = ({ backupId, open, onOpenChange }: Props) => {
	const {
		data: files = [],
		isLoading,
		isError,
		error,
	} = api.backup.listBackupFilesByBackupId.useQuery(
		{ backupId },
		{ enabled: open },
	);

	const download = api.backup.getDownloadUrl.useMutation({
		onSuccess: ({ url }) => window.location.assign(url),
		onError: (error) =>
			notify("error", {
				header: "Couldn't download the file",
				content: error.message,
			}),
	});

	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			size="large"
			header={
				<Header description="Files stored in the destination for this backup.">
					Backup files
				</Header>
			}
			footer={
				<ModalFooter onCancel={() => onOpenChange(false)} cancelLabel="Close" />
			}
		>
			{isError ? (
				<Alert type="error">{error.message}</Alert>
			) : (
				<Table
					variant="embedded"
					loading={isLoading}
					loadingText="Loading backup files"
					items={files}
					trackBy="Name"
					wrapLines
					empty={
						<Box textAlign="center" color="inherit">
							No backup files yet.
						</Box>
					}
					columnDefinitions={[
						{
							id: "name",
							header: "File",
							isRowHeader: true,
							cell: (f) =>
								f.Name.endsWith(".bin") ? (
									<Popover
										triggerType="text"
										size="small"
										content="Encrypted. Restoring it here decrypts it."
									>
										{f.Name}
									</Popover>
								) : (
									f.Name
								),
						},
						{
							id: "date",
							header: "Date",
							cell: (f) =>
								f.ModTime ? new Date(f.ModTime).toLocaleString() : "-",
						},
						{ id: "size", header: "Size", cell: (f) => formatBytes(f.Size) },
						{
							id: "download",
							header: "",
							cell: (f) => (
								<Button
									variant="icon"
									iconName="download"
									ariaLabel={`Download ${f.Name}`}
									loading={
										download.isPending &&
										download.variables?.fileName === f.Name
									}
									disabled={download.isPending}
									onClick={() =>
										download.mutate({ backupId, fileName: f.Name })
									}
								/>
							),
						},
					]}
				/>
			)}
		</Modal>
	);
};
