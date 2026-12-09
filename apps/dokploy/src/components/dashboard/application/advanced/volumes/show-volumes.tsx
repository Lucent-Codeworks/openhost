import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useState } from "react";
import { notify } from "~/components/console/notify";
import { DialogAction } from "~/components/shared/dialog-action";
import { api } from "~/utils/api";
import type { ServiceType } from "../show-resources";
import { AddVolumes } from "./add-volumes";
import { UpdateVolume } from "./update-volume";

interface Props {
	id: string;
	type: ServiceType | "compose";
}

const TYPE_LABEL = { bind: "Bind mount", volume: "Volume", file: "File" };

export const ShowVolumes = ({ id, type }: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canRead = permissions?.volume.read ?? false;
	const canCreate = permissions?.volume.create ?? false;
	const canDelete = permissions?.volume.delete ?? false;
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);

	if (!canRead) return null;

	const queryMap = {
		application: () =>
			api.application.one.useQuery({ applicationId: id }, { enabled: !!id }),
		compose: () =>
			api.compose.one.useQuery({ composeId: id }, { enabled: !!id }),
		libsql: () => api.libsql.one.useQuery({ libsqlId: id }, { enabled: !!id }),
		mariadb: () =>
			api.mariadb.one.useQuery({ mariadbId: id }, { enabled: !!id }),
		mongo: () => api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id }),
		mysql: () => api.mysql.one.useQuery({ mysqlId: id }, { enabled: !!id }),
		postgres: () =>
			api.postgres.one.useQuery({ postgresId: id }, { enabled: !!id }),
		redis: () => api.redis.one.useQuery({ redisId: id }, { enabled: !!id }),
	};
	const { data, refetch, isPending } = queryMap[type]
		? queryMap[type]()
		: api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id });
	const { mutateAsync: deleteVolume } = api.mounts.remove.useMutation();

	const items = data?.mounts ?? [];
	const selected = items.find((m) => m.mountId === selectedId);

	return (
		<SpaceBetween size="m">
			{items.length > 0 && (
				<Alert type="info">
					Redeploy after adding, editing or deleting a mount to apply the
					changes.
				</Alert>
			)}
			<Table
				variant="container"
				loading={isPending}
				loadingText="Loading mounts"
				items={items}
				trackBy="mountId"
				selectionType={canCreate || canDelete ? "single" : undefined}
				selectedItems={selected ? [selected] : []}
				onSelectionChange={({ detail }) =>
					setSelectedId(detail.selectedItems[0]?.mountId ?? null)
				}
				header={
					<Header
						counter={items.length ? `(${items.length})` : undefined}
						description="Persist data across deployments, or inject files into the container."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								{canDelete && (
									<Button
										disabled={!selected}
										onClick={() => setDialog("delete")}
									>
										Delete
									</Button>
								)}
								{canCreate && (
									<>
										<Button
											disabled={!selected}
											onClick={() => setDialog("edit")}
										>
											Edit
										</Button>
										<AddVolumes
											serviceId={id}
											refetch={refetch}
											serviceType={type}
										/>
									</>
								)}
							</SpaceBetween>
						}
					>
						Volumes and mounts
					</Header>
				}
				columnDefinitions={[
					{
						id: "type",
						header: "Type",
						cell: (m) => TYPE_LABEL[m.type],
					},
					{
						id: "source",
						header: "Source",
						isRowHeader: true,
						cell: (m) => (
							<span className="font-mono">
								{m.type === "volume"
									? m.volumeName
									: m.type === "bind"
										? m.hostPath
										: m.filePath}
							</span>
						),
					},
					{
						id: "mountPath",
						header: "Mount path",
						cell: (m) => <span className="font-mono">{m.mountPath}</span>,
					},
				]}
				empty={
					<Box textAlign="center" color="inherit" padding="l">
						<b>No mounts</b>
						<Box variant="p" color="inherit">
							Data written inside the container is lost on redeploy.
						</Box>
					</Box>
				}
			/>
			{selected && (
				<>
					<UpdateVolume
						mountId={selected.mountId}
						type={selected.type}
						refetch={refetch}
						serviceType={type}
						open={dialog === "edit"}
						onOpenChange={(o) => setDialog(o ? "edit" : null)}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(o) => setDialog(o ? "delete" : null)}
						title="Delete mount"
						confirmLabel="Delete"
						description={`Remove the mount at ${selected.mountPath}? Redeploy to apply the change.`}
						onClick={async () => {
							await deleteVolume({ mountId: selected.mountId })
								.then(() => {
									refetch();
									setSelectedId(null);
									notify("success", { header: "Mount deleted" });
								})
								.catch(() =>
									notify("error", { header: "Error deleting the mount" }),
								);
						}}
					/>
				</>
			)}
		</SpaceBetween>
	);
};
