import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FileUpload from "@cloudscape-design/components/file-upload";
import FormField from "@cloudscape-design/components/form-field";
import Icon from "@cloudscape-design/components/icon";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	borderRadiusItem,
	colorBorderDividerDefault,
} from "@cloudscape-design/design-tokens";
import { CircuitBoard, GlobeIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { type BundledIcon, bundledIcons } from "~/lib/bundled-icons";
import { api } from "~/utils/api";
import { sanitizeSvg } from "~/utils/sanitize-svg";

interface ShowIconSettingsProps {
	serviceId: string;
	serviceType: "application" | "compose";
	icon?: string | null;
}

const svgToDataUrl = (icon: BundledIcon): string => {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#${icon.hex}"><path d="${icon.path}"/></svg>`;
	return `data:image/svg+xml;base64,${btoa(svg)}`;
};

export const ShowIconSettings = ({
	serviceId,
	serviceType,
	icon,
}: ShowIconSettingsProps) => {
	const [open, setOpen] = useState(false);
	const [iconSearchQuery, setIconSearchQuery] = useState("");
	const [iconsToShow, setIconsToShow] = useState(24);

	const filteredIcons = useMemo(() => {
		if (!iconSearchQuery) return bundledIcons;
		const q = iconSearchQuery.toLowerCase();
		return bundledIcons.filter(
			(i) =>
				i.title.toLowerCase().includes(q) || i.slug.toLowerCase().includes(q),
		);
	}, [iconSearchQuery]);

	const displayedIcons = filteredIcons.slice(0, iconsToShow);
	const hasMoreIcons = filteredIcons.length > iconsToShow;

	const utils = api.useUtils();
	const { mutateAsync: updateApplication } =
		api.application.update.useMutation();
	const { mutateAsync: updateCompose } = api.compose.update.useMutation();

	const updateIcon = async (newIcon: string | null) => {
		if (serviceType === "compose") {
			await updateCompose({ composeId: serviceId, icon: newIcon });
			await utils.compose.one.invalidate({ composeId: serviceId });
		} else {
			await updateApplication({ applicationId: serviceId, icon: newIcon });
			await utils.application.one.invalidate({ applicationId: serviceId });
		}
	};

	useEffect(() => {
		if (open) {
			setIconSearchQuery("");
			setIconsToShow(24);
		}
	}, [open]);

	const handleIconSelect = async (selectedIcon: BundledIcon) => {
		try {
			const dataUrl = svgToDataUrl(selectedIcon);
			await updateIcon(dataUrl);
			notify("success", { header: "Icon saved" });
			setOpen(false);
		} catch (_error) {
			notify("error", { header: "Couldn't save the icon" });
		}
	};

	const handleRemoveIcon = async () => {
		try {
			await updateIcon(null);
			notify("success", { header: "Icon removed" });
		} catch (_error) {
			notify("error", { header: "Couldn't remove the icon" });
		}
	};

	const handleFileUpload = async (file: File | undefined) => {
		if (!file) return;

		const allowedTypes = [
			"image/jpeg",
			"image/jpg",
			"image/png",
			"image/svg+xml",
		];
		const fileExtension = file.name.split(".").pop()?.toLowerCase();
		const allowedExtensions = ["jpg", "jpeg", "png", "svg"];

		if (
			!allowedTypes.includes(file.type) &&
			!allowedExtensions.includes(fileExtension || "")
		) {
			notify("error", { header: "Only JPG, PNG and SVG files are allowed" });
			return;
		}

		if (file.size > 2 * 1024 * 1024) {
			notify("error", { header: "The image must be smaller than 2 MB" });
			return;
		}

		const isSvg = file.type === "image/svg+xml" || fileExtension === "svg";

		if (isSvg) {
			const text = await file.text();
			const sanitizedDataUrl = sanitizeSvg(text);
			if (!sanitizedDataUrl) {
				notify("error", { header: "That SVG file isn't valid" });
				return;
			}
			try {
				await updateIcon(sanitizedDataUrl);
				notify("success", { header: "Icon saved" });
				setOpen(false);
			} catch (_error) {
				notify("error", { header: "Couldn't save the icon" });
			}
			return;
		}

		const reader = new FileReader();
		reader.onload = async (event) => {
			const result = event.target?.result as string;
			try {
				await updateIcon(result);
				notify("success", { header: "Icon saved" });
				setOpen(false);
			} catch (_error) {
				notify("error", { header: "Couldn't save the icon" });
			}
		};
		reader.readAsDataURL(file);
	};

	return (
		<>
			<button
				type="button"
				onClick={() => setOpen(true)}
				title="Change icon"
				aria-label="Change icon"
				className="flex cursor-pointer items-center justify-center"
			>
				{icon ? (
					// biome-ignore lint/performance/noImgElement: icon is data URL or base64
					<img src={icon} alt="" className="h-8 w-8 object-contain" />
				) : (
					<Icon
						size="medium"
						variant="subtle"
						svg={serviceType === "compose" ? <CircuitBoard /> : <GlobeIcon />}
					/>
				)}
			</button>
			<Modal
				visible={open}
				onDismiss={() => setOpen(false)}
				size="large"
				header="Change icon"
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						cancelLabel="Close"
						extra={
							icon && (
								<Button
									iconName="remove"
									onClick={() => void handleRemoveIcon()}
								>
									Remove icon
								</Button>
							)
						}
					/>
				}
			>
				<SpaceBetween size="l">
					<Input
						type="search"
						value={iconSearchQuery}
						onChange={({ detail }) => setIconSearchQuery(detail.value)}
						placeholder="Search icons, for example react, vue or docker"
						ariaLabel="Search icons"
					/>
					<div className="max-h-[300px] overflow-y-auto">
						{displayedIcons.length === 0 ? (
							<Box textAlign="center" color="text-body-secondary" padding="l">
								No icons match your search.
							</Box>
						) : (
							<SpaceBetween size="s">
								<div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
									{displayedIcons.map((i) => (
										<button
											type="button"
											key={i.slug}
											onClick={() => handleIconSelect(i)}
											title={i.title}
											className="flex min-w-0 cursor-pointer flex-col items-center gap-1 p-2"
											style={{
												border: `1px solid ${colorBorderDividerDefault}`,
												borderRadius: borderRadiusItem,
												background: "none",
											}}
										>
											<svg
												xmlns="http://www.w3.org/2000/svg"
												viewBox="0 0 24 24"
												className="size-7"
												fill={`#${i.hex}`}
												aria-hidden
											>
												<path d={i.path} />
											</svg>
											<span className="w-full truncate text-center">
												<Box
													variant="small"
													color="text-body-secondary"
													display="inline"
												>
													{i.title}
												</Box>
											</span>
										</button>
									))}
								</div>
								{hasMoreIcons && (
									<Box textAlign="center">
										<Button onClick={() => setIconsToShow((prev) => prev + 24)}>
											Load more ({filteredIcons.length - iconsToShow} remaining)
										</Button>
									</Box>
								)}
							</SpaceBetween>
						)}
					</div>
					<FormField
						label="Upload a custom icon"
						constraintText="JPG, PNG or SVG, up to 2 MB."
					>
						<FileUpload
							value={[]}
							onChange={({ detail }) => void handleFileUpload(detail.value[0])}
							accept=".jpg,.jpeg,.png,.svg,image/jpeg,image/png,image/svg+xml"
							i18nStrings={{
								uploadButtonText: () => "Choose file",
								dropzoneText: () => "Drop an icon to upload",
								removeFileAriaLabel: () => "Remove file",
								errorIconAriaLabel: "Error",
								warningIconAriaLabel: "Warning",
							}}
						/>
					</FormField>
				</SpaceBetween>
			</Modal>
		</>
	);
};
