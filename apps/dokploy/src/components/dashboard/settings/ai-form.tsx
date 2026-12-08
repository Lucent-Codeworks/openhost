import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import { HandleAi } from "./handle-ai";
import { HandleAiProviders } from "./handle-ai-providers";

export const AiForm = () => {
	const { data, refetch, isPending } = api.ai.getAll.useQuery();
	const { mutateAsync, isPending: isRemoving } = api.ai.delete.useMutation();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: currentUser } = api.user.get.useQuery();

	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
	const configs = data ?? [];
	const selected = configs.find((c) => c.aiId === selectedId) ?? null;
	const isOrgAdmin =
		currentUser?.role === "owner" || currentUser?.role === "admin";

	const handleDelete = async () => {
		if (!selected) return;
		try {
			await mutateAsync({ aiId: selected.aiId });
			notify("success", { header: `Deleted ${selected.name}` });
			setSelectedId(null);
			refetch();
		} catch {
			notify("error", { header: "Couldn't delete the AI configuration" });
		}
	};

	return (
		<>
			<Table
				variant="full-page"
				loading={isPending}
				loadingText="Loading AI configurations"
				items={configs}
				trackBy="aiId"
				selectionType="single"
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.aiId ?? null)
				}
				header={
					<Header
						variant="awsui-h1-sticky"
						counter={`(${configs.length})`}
						description="Models openhost uses for AI-assisted features."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								{permissions?.ai.delete && (
									<Button
										disabled={!selected}
										loading={isRemoving}
										onClick={() => setDialog("delete")}
									>
										Delete
									</Button>
								)}
								{permissions?.ai.update && (
									<Button
										disabled={!selected}
										onClick={() => setDialog("edit")}
									>
										Edit
									</Button>
								)}
								{isOrgAdmin && <HandleAiProviders />}
								{permissions?.ai.create && <HandleAi />}
							</SpaceBetween>
						}
					>
						AI settings
					</Header>
				}
				empty={
					<Box textAlign="center" color="inherit" padding="s">
						<SpaceBetween size="xs">
							<b>No AI configurations</b>
							<Box color="inherit">Add one to turn on AI features.</Box>
						</SpaceBetween>
					</Box>
				}
				columnDefinitions={[
					{
						id: "name",
						header: "Name",
						cell: (c) => c.name,
						isRowHeader: true,
					},
					{ id: "model", header: "Model", cell: (c) => c.model },
					{
						id: "url",
						header: "API URL",
						cell: (c) => <Box variant="code">{c.apiUrl}</Box>,
					},
					{
						id: "enabled",
						header: "Status",
						cell: (c) =>
							c.isEnabled ? (
								<StatusIndicator type="success">Enabled</StatusIndicator>
							) : (
								<StatusIndicator type="stopped">Disabled</StatusIndicator>
							),
					},
				]}
			/>
			{selected && (
				<HandleAi
					aiId={selected.aiId}
					open={dialog === "edit"}
					onOpenChange={(open) => setDialog(open ? "edit" : null)}
				/>
			)}
			<DialogAction
				open={dialog === "delete"}
				onOpenChange={(open) => setDialog(open ? "delete" : null)}
				title="Delete AI configuration"
				confirmLabel="Delete"
				description={`Delete ${selected?.name ?? "this configuration"}?`}
				onClick={handleDelete}
			/>
		</>
	);
};
