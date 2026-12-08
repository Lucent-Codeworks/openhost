import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import Button from "@cloudscape-design/components/button";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { api } from "~/utils/api";

const Schema = z.object({
	providers: z.array(
		z.object({
			name: z.string().min(1, { message: "Name is required" }),
			apiUrl: z.string().url({ message: "Please enter a valid URL" }),
		}),
	),
});

type Schema = z.infer<typeof Schema>;

export const HandleAiProviders = () => {
	const utils = api.useUtils();
	const [open, setOpen] = useState(false);
	const { data: providers } = api.ai.getCustomProviders.useQuery();
	const { mutateAsync, isPending } = api.ai.saveCustomProviders.useMutation();

	const form = useForm<Schema>({
		resolver: zodResolver(Schema),
		defaultValues: { providers: [] },
	});
	const { fields, append, remove } = useFieldArray({
		control: form.control,
		name: "providers",
	});

	useEffect(() => {
		if (open) form.reset({ providers: providers ?? [] });
	}, [open, providers, form]);

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await mutateAsync({ providers: data.providers });
			await utils.ai.getCustomProviders.invalidate();
			notify("success", { header: "Custom providers saved" });
			setOpen(false);
		} catch (error) {
			notify("error", {
				header: "Couldn't save custom providers",
				content: error instanceof Error ? error.message : undefined,
			});
		}
	});

	const errors = form.formState.errors.providers;

	return (
		<>
			<Button onClick={() => setOpen(true)}>Custom providers</Button>
			<Modal
				visible={open}
				onDismiss={() => setOpen(false)}
				size="large"
				header="Custom AI providers"
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel="Save"
						onPrimary={onSubmit}
						loading={isPending}
					/>
				}
			>
				<AttributeEditor
					items={fields}
					addButtonText="Add provider"
					removeButtonText="Remove"
					onAddButtonClick={() => append({ name: "", apiUrl: "" })}
					onRemoveButtonClick={({ detail }) => remove(detail.itemIndex)}
					empty="No custom providers. The built-in provider list is used."
					additionalInfo="Define your own providers, such as an internal LLM platform. Once one exists, AI configurations can only use these."
					definition={[
						{
							label: "Name",
							errorText: (_item, i) => errors?.[i]?.name?.message,
							control: (_item, i) => (
								<Controller
									control={form.control}
									name={`providers.${i}.name`}
									render={({ field }) => (
										<Input
											value={field.value}
											placeholder="Internal LLM"
											onChange={({ detail }) => field.onChange(detail.value)}
										/>
									)}
								/>
							),
						},
						{
							label: "API URL",
							errorText: (_item, i) => errors?.[i]?.apiUrl?.message,
							control: (_item, i) => (
								<Controller
									control={form.control}
									name={`providers.${i}.apiUrl`}
									render={({ field }) => (
										<Input
											value={field.value}
											placeholder="https://llm.internal.company/v1"
											onChange={({ detail }) => field.onChange(detail.value)}
										/>
									)}
								/>
							),
						},
					]}
				/>
			</Modal>
		</>
	);
};
