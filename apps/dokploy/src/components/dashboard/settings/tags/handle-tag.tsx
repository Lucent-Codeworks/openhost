import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { zodResolver } from "@hookform/resolvers/zod";
import { type ReactNode, useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { TagLabel } from "~/components/console/shared/tag-label";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const TagSchema = z.object({
	name: z
		.string()
		.min(1, "Tag name is required")
		.max(50, "Tag name must be less than 50 characters")
		.refine(
			(name) => {
				const trimmedName = name.trim();
				const validNameRegex =
					/^[\p{L}\p{N}_-][\p{L}\p{N}\s_.-]*[\p{L}\p{N}_-]$/u;
				return validNameRegex.test(trimmedName);
			},
			{
				message:
					"Tag name must start and end with a letter, number, hyphen or underscore. Spaces are allowed in between.",
			},
		)
		.transform((name) => name.trim()),
	color: z.string().optional(),
});

type Tag = z.infer<typeof TagSchema>;

const DEFAULT_COLOR = "#3b82f6";

interface HandleTagProps {
	tagId?: string;
	/**
	 * Called with the new tag's id after it is created, so callers embedding
	 * this dialog (e.g. the tag selector) can select the tag right away.
	 */
	onCreated?: (tagId: string) => void;
	children?: ReactNode;
	/** Controlled mode; without children no trigger is rendered. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleTag = ({
	tagId,
	onCreated,
	children,
	open,
	onOpenChange,
}: HandleTagProps) => {
	const utils = api.useUtils();
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};

	const { mutateAsync, error, isError } = tagId
		? api.tag.update.useMutation()
		: api.tag.create.useMutation();

	const { data: tag } = api.tag.one.useQuery(
		{
			tagId: tagId || "",
		},
		{
			enabled: !!tagId,
		},
	);

	const form = useForm<Tag>({
		defaultValues: {
			name: "",
			color: DEFAULT_COLOR,
		},
		resolver: zodResolver(TagSchema),
	});

	useEffect(() => {
		if (tag) {
			form.reset({
				name: tag.name ?? "",
				color: tag.color ?? DEFAULT_COLOR,
			});
		} else {
			form.reset({
				name: "",
				color: DEFAULT_COLOR,
			});
		}
	}, [form, form.reset, tag]);

	const onSubmit = async (data: Tag) => {
		await mutateAsync({
			name: data.name,
			color: data.color,
			tagId: tagId || "",
		})
			.then(async (result) => {
				await utils.tag.all.invalidate();
				if (!tagId && result?.tagId) {
					onCreated?.(result.tagId);
				}
				notify("success", {
					header: tagId
						? `Updated tag ${data.name}`
						: `Created tag ${data.name}`,
				});
				setIsOpen(false);
				form.reset();
			})
			.catch(() => {
				notify("error", {
					header: tagId ? "Couldn't update the tag" : "Couldn't create the tag",
				});
			});
	};

	const submit = () => void form.handleSubmit(onSubmit)();
	const colorValue = form.watch("color");
	const showTrigger = open === undefined || children !== undefined;

	return (
		<>
			{showTrigger && (
				<Trigger onOpen={() => setIsOpen(true)}>
					{children ??
						(tagId ? (
							<Button variant="icon" iconName="edit" ariaLabel="Edit tag" />
						) : (
							<Button variant="primary">Create tag</Button>
						))}
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				header={tagId ? "Edit tag" : "Create tag"}
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel={tagId ? "Save changes" : "Create tag"}
						onPrimary={submit}
						loading={form.formState.isSubmitting}
					/>
				}
			>
				{/*
				 * This dialog can be rendered inside another form (e.g. the tag
				 * selector in the project dialog). React propagates events through the
				 * React tree, not the DOM tree, so without stopPropagation submitting
				 * this form would also submit the outer one.
				 */}
				<form
					onSubmit={(e) => {
						e.preventDefault();
						e.stopPropagation();
						submit();
					}}
				>
					<SpaceBetween size="l">
						<Box variant="p" color="text-body-secondary">
							{tagId
								? "Change the tag's name and colour."
								: "Tags help you organize and filter your projects."}
						</Box>
						{isError && <Alert type="error">{error?.message}</Alert>}
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="e.g. Production, Client, Internal"
						/>
						<Controller
							control={form.control}
							name="color"
							render={({ field, fieldState }) => (
								<FormField
									label={
										<span>
											Colour <i>- optional</i>
										</span>
									}
									description="Choose a colour to easily identify this tag."
									errorText={fieldState.error?.message}
								>
									<div className="flex items-center gap-2">
										<input
											type="color"
											aria-label="Pick a colour"
											className="shrink-0 cursor-pointer"
											style={{
												width: 32,
												height: 32,
												padding: 0,
												border: "none",
												background: "none",
											}}
											value={field.value || DEFAULT_COLOR}
											onChange={(e) => field.onChange(e.target.value)}
										/>
										<div className="min-w-0 flex-1">
											<Input
												placeholder={DEFAULT_COLOR}
												value={field.value || ""}
												onBlur={field.onBlur}
												onChange={({ detail }) => {
													if (
														detail.value.startsWith("#") ||
														detail.value === ""
													) {
														field.onChange(detail.value);
													}
												}}
											/>
										</div>
									</div>
								</FormField>
							)}
						/>
						{colorValue && (
							<FormField label="Preview">
								<TagLabel
									name={form.watch("name") || "Tag name"}
									color={colorValue}
								/>
							</FormField>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
