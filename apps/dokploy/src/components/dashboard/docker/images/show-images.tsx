import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { DialogAction } from "~/components/shared/dialog-action";
import { api, type RouterOutputs } from "~/utils/api";

type ImageBase = RouterOutputs["dockerImage"]["getImages"][number];
type ImageRow = ImageBase & { key: string };
type Dialog = "config" | "delete" | null;

interface Props {
	serverId?: string;
}

const SIZE_UNITS: Record<string, number> = {
	b: 1,
	kb: 1e3,
	mb: 1e6,
	gb: 1e9,
	tb: 1e12,
};

const parseSize = (size?: string) => {
	if (!size) return -1;
	const match = /^([\d.]+)\s*([a-zA-Z]+)$/.exec(size.trim());
	if (!match?.[1] || !match[2]) return -1;
	return Number(match[1]) * (SIZE_UNITS[match[2].toLowerCase()] ?? 1);
};

const getReference = (image: ImageBase) =>
	image.Repository !== "<none>" && image.Tag !== "<none>"
		? `${image.Repository}:${image.Tag}`
		: image.ID;

const FORCE_HINT_REGEX =
	/must be forced|image is being used|referenced in multiple repositories/i;

const ShowImageConfig = ({
	imageRef,
	serverId,
	open,
	onClose,
}: {
	imageRef: string;
	serverId?: string;
	open: boolean;
	onClose: () => void;
}) => {
	const { data, isLoading, error } = api.dockerImage.getImageConfig.useQuery(
		{ imageRef, serverId },
		{ enabled: open },
	);
	return (
		<Modal
			visible={open}
			onDismiss={onClose}
			size="large"
			header={
				<Header description={`docker image inspect ${imageRef}`}>
					Image config
				</Header>
			}
			footer={<ModalFooter onCancel={onClose} cancelLabel="Close" />}
		>
			{error ? (
				<Alert type="error">{error.message}</Alert>
			) : isLoading ? (
				<StatusIndicator type="loading">Loading the config</StatusIndicator>
			) : (
				<CodeEditor
					language="json"
					lineWrapping
					lineNumbers={false}
					readOnly
					wrapperClassName="h-[60vh] font-mono"
					value={JSON.stringify(data, null, 2)}
				/>
			)}
		</Modal>
	);
};

export const ShowImages = ({ serverId }: Props) => {
	const utils = api.useUtils();
	const {
		data: images,
		isLoading,
		isFetching,
		refetch,
	} = api.dockerImage.getImages.useQuery({ serverId });
	const { mutateAsync: removeImage } =
		api.dockerImage.removeImage.useMutation();
	const [dialog, setDialog] = useState<Dialog>(null);
	const [forcePrompt, setForcePrompt] = useState<{
		image: ImageRow;
		message: string;
	} | null>(null);

	const rows = useMemo<ImageRow[]>(
		() =>
			(images ?? []).map((image) => ({
				...image,
				key: `${image.ID}-${image.Repository}-${image.Tag}`,
			})),
		[images],
	);

	const {
		items,
		collectionProps,
		filterProps,
		filteredItemsCount,
		paginationProps,
	} = useCollection(rows, {
		filtering: {
			fields: ["Repository", "Tag", "ID"],
			empty: (
				<Box textAlign="center" color="inherit">
					No images.
				</Box>
			),
			noMatch: (
				<Box textAlign="center" color="inherit">
					No images match the filter.
				</Box>
			),
		},
		sorting: {
			defaultState: { sortingColumn: { sortingField: "Repository" } },
		},
		pagination: { pageSize: 25 },
		selection: { trackBy: "key" },
	});
	const selected = collectionProps.selectedItems?.[0];

	const handleDelete = async (image: ImageRow, force = false) => {
		try {
			await removeImage({
				repository: image.Repository,
				tag: image.Tag,
				id: image.ID,
				force,
				serverId,
			});
			notify("success", { header: "Image deleted" });
			setForcePrompt(null);
			await utils.dockerImage.getImages.invalidate();
		} catch (error) {
			const message = error instanceof Error ? error.message : "Unknown error";
			if (!force && FORCE_HINT_REGEX.test(message))
				setForcePrompt({ image, message });
			else
				notify("error", {
					header: "Couldn't delete the image",
					content: message,
				});
		}
	};

	return (
		<>
			<Table
				{...collectionProps}
				variant="container"
				selectionType="single"
				loading={isLoading}
				loadingText="Loading images"
				items={items}
				trackBy="key"
				header={
					<Header
						variant="h2"
						counter={images ? `(${images.length})` : undefined}
						description="Docker images on the selected server."
						actions={
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									iconName="refresh"
									ariaLabel="Refresh images"
									loading={isFetching && !isLoading}
									onClick={() => refetch()}
								/>
								<Button
									disabled={!selected}
									onClick={() => setDialog("config")}
								>
									View config
								</Button>
								<Button
									disabled={!selected}
									onClick={() => setDialog("delete")}
								>
									Delete
								</Button>
							</SpaceBetween>
						}
					>
						Images
					</Header>
				}
				filter={
					<TextFilter
						{...filterProps}
						filteringPlaceholder="Find by repository, tag or ID"
						countText={`${filteredItemsCount} ${filteredItemsCount === 1 ? "match" : "matches"}`}
					/>
				}
				pagination={<Pagination {...paginationProps} />}
				columnDefinitions={[
					{
						id: "repository",
						header: "Repository",
						isRowHeader: true,
						sortingField: "Repository",
						cell: (i) => (
							<span className="block max-w-72 truncate" title={i.Repository}>
								{i.Repository}
							</span>
						),
					},
					{ id: "tag", header: "Tag", sortingField: "Tag", cell: (i) => i.Tag },
					{
						id: "id",
						header: "Image ID",
						sortingField: "ID",
						cell: (i) => <Box variant="code">{i.ID}</Box>,
					},
					{
						id: "size",
						header: "Size",
						sortingComparator: (a, b) => parseSize(a.Size) - parseSize(b.Size),
						cell: (i) => i.Size,
					},
					{
						id: "created",
						header: "Created",
						sortingComparator: (a, b) =>
							(new Date(a.CreatedAt).getTime() || 0) -
							(new Date(b.CreatedAt).getTime() || 0),
						cell: (i) => i.CreatedSince,
					},
				]}
			/>
			{selected && (
				<>
					<ShowImageConfig
						imageRef={getReference(selected)}
						serverId={serverId}
						open={dialog === "config"}
						onClose={() => setDialog(null)}
					/>
					<DialogAction
						open={dialog === "delete"}
						onOpenChange={(open) => !open && setDialog(null)}
						title={`Delete ${getReference(selected)}?`}
						confirmLabel="Delete"
						description="The image is removed from Docker. You can't undo this."
						onClick={() => handleDelete(selected)}
					/>
				</>
			)}
			<DialogAction
				open={!!forcePrompt}
				onOpenChange={(open) => !open && setForcePrompt(null)}
				title="Force delete the image?"
				confirmLabel="Force delete"
				description={`${forcePrompt?.message ?? ""} Forcing it can affect containers that still use the image.`}
				onClick={async () => {
					if (forcePrompt) await handleDelete(forcePrompt.image, true);
				}}
			/>
		</>
	);
};
