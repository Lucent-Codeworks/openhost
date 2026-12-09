import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfToggle } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const schema = z.object({
	regex: z.string().min(1, "Regex required"),
	permanent: z.boolean(),
	replacement: z.string().min(1, "Replacement required"),
});

type FormValues = z.infer<typeof schema>;

const PRESETS = [
	{
		id: "to-www",
		label: "Redirect to www",
		redirect: {
			regex: "^https?://(?:www.)?(.+)",
			permanent: true,
			replacement: "https://www.${1}",
		},
	},
	{
		id: "to-non-www",
		label: "Redirect to non-www",
		redirect: {
			regex: "^https?://www.(.+)",
			permanent: true,
			replacement: "https://${1}",
		},
	},
];

interface Props {
	applicationId: string;
	redirectId?: string;
	/** Label of the default button. */
	children?: ReactNode;
	/** Replaces the default button, e.g. with a menu item. */
	trigger?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleRedirect = ({
	applicationId,
	redirectId,
	children,
	trigger,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [preset, setPreset] = useState<string | null>(null);

	const { data, refetch } = api.redirects.one.useQuery(
		{ redirectId: redirectId || "" },
		{ enabled: !!redirectId && visible },
	);
	const utils = api.useUtils();
	const { mutateAsync, isPending, error, isError } = redirectId
		? api.redirects.update.useMutation()
		: api.redirects.create.useMutation();

	const form = useForm<FormValues>({
		defaultValues: { permanent: false, regex: "", replacement: "" },
		resolver: zodResolver(schema),
	});

	useEffect(() => {
		if (!visible) return;
		setPreset(null);
		form.reset({
			permanent: data?.permanent || false,
			regex: data?.regex || "",
			replacement: data?.replacement || "",
		});
	}, [visible, data]);

	const onSubmit = form.handleSubmit(async (values) => {
		await mutateAsync({
			applicationId,
			...values,
			redirectId: redirectId || "",
		})
			.then(async () => {
				notify("success", {
					header: redirectId ? "Redirect updated" : "Redirect added",
				});
				await utils.application.one.invalidate({ applicationId });
				if (redirectId) refetch();
				await utils.application.readTraefikConfig.invalidate({ applicationId });
				setVisible(false);
			})
			.catch(() => {
				notify("error", {
					header: redirectId
						? "Error updating the redirect"
						: "Error adding the redirect",
				});
			});
	});

	const options = PRESETS.map((p) => ({ label: p.label, value: p.id }));

	return (
		<>
			{trigger ? (
				<Trigger onOpen={() => setVisible(true)}>{trigger}</Trigger>
			) : (
				open === undefined && (
					<Button onClick={() => setVisible(true)}>
						{children ?? (redirectId ? "Edit" : "Add redirect")}
					</Button>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				header={redirectId ? "Edit redirect" : "Add redirect"}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel={redirectId ? "Save" : "Add"}
						onPrimary={onSubmit}
						loading={isPending}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						onSubmit();
					}}
				>
					<SpaceBetween size="m">
						{isError && <Alert type="error">{error?.message}</Alert>}
						<FormField
							label="Preset"
							description="Fill the form from a common redirect."
						>
							<Select
								selectedOption={options.find((o) => o.value === preset) ?? null}
								placeholder="No preset"
								options={options}
								onChange={({ detail }) => {
									const match = PRESETS.find(
										(p) => p.id === detail.selectedOption.value,
									);
									if (!match) return;
									setPreset(match.id);
									form.reset(match.redirect, { keepDefaultValues: true });
								}}
							/>
						</FormField>
						<RhfInput
							control={form.control}
							name="regex"
							label="Regex"
							placeholder="^http://localhost/(.*)"
						/>
						<RhfInput
							control={form.control}
							name="replacement"
							label="Replacement"
							placeholder="http://mydomain/$1"
						/>
						<RhfToggle
							control={form.control}
							name="permanent"
							label="Permanent redirect"
							description="Tells browsers the redirect is permanent, so they can cache it."
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
