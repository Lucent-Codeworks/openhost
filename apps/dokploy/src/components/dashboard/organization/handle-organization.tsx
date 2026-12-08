import FileUpload from "@cloudscape-design/components/file-upload";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { Logo } from "~/components/shared/logo";
import { api } from "~/utils/api";
import { resizeImage } from "~/utils/image-processing";
import { sanitizeSvg } from "~/utils/sanitize-svg";

const organizationSchema = z.object({
	name: z.string().min(1, { message: "Organization name is required" }),
	logo: z.string().optional(),
});

type OrganizationFormValues = z.infer<typeof organizationSchema>;

const ALLOWED_TYPES = [
	"image/jpeg",
	"image/jpg",
	"image/png",
	"image/svg+xml",
	"image/webp",
];
const ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "svg", "webp"];

interface Props {
	/** Edits this organization; omit to create one. */
	organizationId?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export function OrganizationModal({
	organizationId,
	open,
	onOpenChange,
}: Props) {
	const [file, setFile] = useState<File[]>([]);
	const [isUploading, setIsUploading] = useState(false);
	// Bumped on every new upload or close, so a slow resize of an earlier file
	// can't overwrite the logo picked after it.
	const uploadCounter = useRef(0);
	const utils = api.useUtils();
	const { data: organization } = api.organization.one.useQuery(
		{ organizationId: organizationId ?? "" },
		{ enabled: !!organizationId && open, refetchOnWindowFocus: false },
	);
	const create = api.organization.create.useMutation();
	const update = api.organization.update.useMutation();
	const isPending = create.isPending || update.isPending;

	const form = useForm<OrganizationFormValues>({
		resolver: zodResolver(organizationSchema),
		defaultValues: { name: "", logo: "" },
	});
	const logo = form.watch("logo");

	useEffect(() => {
		if (!open) return;
		form.reset({
			name: organization?.name ?? "",
			logo: organization?.logo ?? "",
		});
		setFile([]);
	}, [open, organization, form]);

	const close = () => {
		uploadCounter.current++;
		setIsUploading(false);
		onOpenChange(false);
	};

	const onSubmit = async (values: OrganizationFormValues) => {
		if (isUploading) return;
		try {
			if (organizationId) {
				await update.mutateAsync({
					organizationId,
					name: values.name,
					logo: values.logo,
				});
			} else {
				await create.mutateAsync({ name: values.name, logo: values.logo });
			}
			notify("success", {
				header: organizationId
					? "Organization updated"
					: `Organization ${values.name} created`,
			});
			await utils.organization.all.invalidate();
			if (organizationId) {
				await utils.organization.one.invalidate({ organizationId });
				await utils.organization.active.invalidate();
			}
			close();
		} catch (error) {
			notify("error", {
				header: organizationId
					? "Couldn't update the organization"
					: "Couldn't create the organization",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	};

	const handleFile = async (picked: File | undefined) => {
		setFile(picked ? [picked] : []);
		if (!picked) return;
		const uploadId = ++uploadCounter.current;
		const extension = picked.name.split(".").pop()?.toLowerCase() ?? "";
		if (
			!ALLOWED_TYPES.includes(picked.type) &&
			!ALLOWED_EXTENSIONS.includes(extension)
		) {
			form.setError("logo", {
				message: "Only JPG, PNG, WEBP and SVG files are allowed",
			});
			return;
		}
		if (picked.size > 2 * 1024 * 1024) {
			form.setError("logo", { message: "The image must be smaller than 2 MB" });
			return;
		}
		setIsUploading(true);
		try {
			const isSvg = picked.type === "image/svg+xml" || extension === "svg";
			const dataUrl = isSvg
				? sanitizeSvg(await picked.text())
				: // Raster logos are shrunk to 256px WebP so they stay small in the database.
					await resizeImage(picked, 256);
			if (uploadId !== uploadCounter.current) return;
			if (!dataUrl) {
				form.setError("logo", { message: "That SVG file isn't valid" });
				return;
			}
			form.setValue("logo", dataUrl, { shouldValidate: true });
		} catch {
			if (uploadId === uploadCounter.current) {
				form.setError("logo", { message: "Couldn't process that image" });
			}
		} finally {
			if (uploadId === uploadCounter.current) setIsUploading(false);
		}
	};

	return (
		<Modal
			visible={open}
			onDismiss={close}
			header={
				<Header
					description={
						organizationId
							? "Change the organization's name and logo."
							: "Create a new organization to manage your projects."
					}
				>
					{organizationId ? "Edit organization" : "Create organization"}
				</Header>
			}
			footer={
				<ModalFooter
					onCancel={close}
					primaryLabel={organizationId ? "Save changes" : "Create organization"}
					onPrimary={form.handleSubmit(onSubmit)}
					loading={isPending}
					disabled={isUploading}
				/>
			}
		>
			<form onSubmit={form.handleSubmit(onSubmit)}>
				<SpaceBetween size="m">
					<RhfInput control={form.control} name="name" label="Name" />
					<RhfInput
						control={form.control}
						name="logo"
						label="Logo URL"
						optional
						placeholder="https://example.com/logo.png"
						description="Paste an image URL or upload a file below."
					/>
					<FormField
						label="Upload a logo"
						constraintText="JPG, PNG, WEBP or SVG, up to 2 MB."
					>
						<SpaceBetween direction="horizontal" size="s" alignItems="center">
							<div className="flex size-10 items-center justify-center">
								{logo ? (
									// biome-ignore lint/performance/noImgElement: user uploaded logo preview
									<img
										src={logo}
										alt="Logo preview"
										className="size-10 object-contain"
									/>
								) : (
									<Logo className="size-8" />
								)}
							</div>
							<FileUpload
								value={file}
								onChange={({ detail }) => void handleFile(detail.value[0])}
								accept=".jpg,.jpeg,.png,.svg,.webp"
								i18nStrings={{
									uploadButtonText: () => "Choose file",
									dropzoneText: () => "Drop a file to upload",
									removeFileAriaLabel: () => "Remove file",
									errorIconAriaLabel: "Error",
									warningIconAriaLabel: "Warning",
								}}
							/>
						</SpaceBetween>
					</FormField>
				</SpaceBetween>
			</form>
		</Modal>
	);
}
