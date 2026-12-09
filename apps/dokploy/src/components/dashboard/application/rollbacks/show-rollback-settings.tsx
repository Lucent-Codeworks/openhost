import Alert from "@cloudscape-design/components/alert";
import FormField from "@cloudscape-design/components/form-field";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { RhfToggle } from "~/components/kit/rhf";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const formSchema = z
	.object({
		rollbackActive: z.boolean(),
		rollbackRegistryId: z.string().optional(),
	})
	.superRefine((values, ctx) => {
		if (
			values.rollbackActive &&
			(!values.rollbackRegistryId || values.rollbackRegistryId === "none")
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["rollbackRegistryId"],
				message: "Choose a registry to turn on rollbacks.",
			});
		}
	});

type FormValues = z.infer<typeof formSchema>;

interface Props {
	applicationId: string;
	/** The element that opens the settings. */
	children?: ReactNode;
	/** Controlled mode, for opening from a ButtonDropdown item. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const ShowRollbackSettings = ({
	applicationId,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const follow = useFollow();
	const { data: application, refetch } = api.application.one.useQuery(
		{
			applicationId,
		},
		{
			enabled: !!applicationId,
		},
	);

	const { mutateAsync: updateApplication, isPending } =
		api.application.update.useMutation();

	const { data: registries } = api.registry.all.useQuery();

	const form = useForm<FormValues>({
		resolver: zodResolver(formSchema),
		defaultValues: {
			rollbackActive: application?.rollbackActive ?? false,
			rollbackRegistryId: application?.rollbackRegistryId || "",
		},
	});

	useEffect(() => {
		if (application) {
			form.reset({
				rollbackActive: application.rollbackActive ?? false,
				rollbackRegistryId: application.rollbackRegistryId || "",
			});
		}
	}, [application, form]);

	const onSubmit = async (data: FormValues) => {
		await updateApplication({
			applicationId,
			rollbackActive: data.rollbackActive,
			rollbackRegistryId:
				data.rollbackRegistryId === "none" || !data.rollbackRegistryId
					? null
					: data.rollbackRegistryId,
		})
			.then(() => {
				notify("success", { header: "Rollback settings updated" });
				setIsOpen(false);
				refetch();
			})
			.catch(() => {
				notify("error", { header: "Couldn't update the rollback settings" });
			});
	};

	const submit = form.handleSubmit(onSubmit);
	const registryOptions = [
		{ value: "none", label: "None" },
		...(registries ?? []).map((registry) => ({
			value: registry.registryId,
			label: registry.registryName,
		})),
	];

	return (
		<>
			{children && <Trigger onOpen={() => setIsOpen(true)}>{children}</Trigger>}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				header="Rollback settings"
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel="Save"
						onPrimary={() => void submit()}
						loading={isPending}
					/>
				}
			>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void submit();
					}}
				>
					<SpaceBetween size="l">
						<Alert type="warning">
							Rollbacks keep an image of each deployment, which uses more
							storage. Cleaning the build cache by hand can delete those images,
							and you can't roll back to them afterwards.
						</Alert>
						<RhfToggle
							control={form.control}
							name="rollbackActive"
							label="Turn on rollbacks"
							description="Lets you roll back to a previous deployment."
						/>
						{form.watch("rollbackActive") && (
							<Controller
								control={form.control}
								name="rollbackRegistryId"
								render={({ field, fieldState }) => (
									<FormField
										label="Rollback registry"
										description="The registry where rollback images are stored."
										errorText={fieldState.error?.message}
										warningText={
											!registries || registries.length === 0 ? (
												<>
													No registries are available.{" "}
													<Link
														href="/dashboard/settings/registry"
														onFollow={follow}
														fontSize="inherit"
													>
														Add a registry
													</Link>{" "}
													before turning on rollbacks.
												</>
											) : undefined
										}
									>
										<Select
											selectedOption={
												registryOptions.find(
													(o) => o.value === (field.value || "none"),
												) ?? null
											}
											onChange={({ detail }) =>
												field.onChange(detail.selectedOption.value)
											}
											options={registryOptions}
											placeholder="Choose a registry"
											invalid={!!fieldState.error}
										/>
									</FormField>
								)}
							/>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
