import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useEffect, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";

interface Props {
	composeId: string;
}

export const ShowConvertedCompose = ({ composeId }: Props) => {
	const [visible, setVisible] = useState(false);
	const {
		data: compose,
		error,
		refetch,
	} = api.compose.getConvertedCompose.useQuery(
		{ composeId },
		{ retry: false, enabled: visible },
	);
	const { mutateAsync, isPending } = api.compose.fetchSourceType.useMutation();

	const fetchSource = (announce: boolean) =>
		mutateAsync({ composeId })
			.then(() => {
				refetch();
				if (announce) notify("success", { header: "Fetched the source" });
			})
			.catch((err) => {
				if (announce)
					notify("error", {
						header: "Couldn't fetch the source",
						content: err.message,
					});
			});

	useEffect(() => {
		if (visible) void fetchSource(false);
	}, [visible]);

	const isEmpty = compose?.length === 5;

	return (
		<>
			<Button iconName="file" onClick={() => setVisible(true)}>
				Preview compose
			</Button>
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="max"
				header={
					<Header
						description="The compose file as deployed, with your domains added. Conversion needs at least one domain."
						actions={
							<Button
								iconName="refresh"
								loading={isPending}
								onClick={() => void fetchSource(true)}
							>
								Refresh
							</Button>
						}
					>
						Converted compose
					</Header>
				}
				footer={
					<ModalFooter onCancel={() => setVisible(false)} cancelLabel="Close" />
				}
			>
				{error && <Alert type="error">{error.message}</Alert>}
				{isPending ? (
					<StatusIndicator type="loading">Fetching the source</StatusIndicator>
				) : isEmpty ? (
					<Box textAlign="center" color="text-body-secondary" padding="xl">
						Nothing to preview yet.
					</Box>
				) : (
					<CodeEditor
						value={compose || ""}
						language="yaml"
						readOnly
						wrapperClassName="h-[60vh] font-mono"
					/>
				)}
			</Modal>
		</>
	);
};
