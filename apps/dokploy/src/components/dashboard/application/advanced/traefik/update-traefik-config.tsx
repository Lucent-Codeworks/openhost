import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { parse, stringify, YAMLParseError } from "yaml";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { CodeEditor } from "~/components/shared/code-editor";
import { api } from "~/utils/api";

interface Props {
	applicationId: string;
}

export const validateAndFormatYAML = (yamlText: string) => {
	try {
		const obj = parse(yamlText);
		const formattedYaml = stringify(obj, { indent: 4 });
		return { valid: true, formattedYaml, error: null };
	} catch (error) {
		if (error instanceof YAMLParseError) {
			return {
				valid: false,
				formattedYaml: yamlText,
				error: error.message,
			};
		}
		return {
			valid: false,
			formattedYaml: yamlText,
			error: "An unexpected error occurred while processing the YAML.",
		};
	}
};

const PLACEHOLDER = `http:
    routers:
        router-name:
            rule: Host('domain.com')
            service: container-name
            entryPoints:
                - web
            tls: false
            middlewares: []`;

export const UpdateTraefikConfig = ({ applicationId }: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canWrite = permissions?.traefikFiles.write ?? false;
	const [open, setOpen] = useState(false);
	const [skipYamlValidation, setSkipYamlValidation] = useState(false);
	const { data, refetch } = api.application.readTraefikConfig.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const { mutateAsync, isPending, error, isError } =
		api.application.updateTraefikConfig.useMutation();

	const form = useForm<{ traefikConfig: string }>({
		defaultValues: { traefikConfig: "" },
	});

	useEffect(() => {
		if (data) form.reset({ traefikConfig: data });
	}, [data]);

	const close = () => {
		setOpen(false);
		form.reset({ traefikConfig: data || "" });
		setSkipYamlValidation(false);
	};

	const onSubmit = form.handleSubmit(async ({ traefikConfig }) => {
		if (!skipYamlValidation) {
			const { valid, error } = validateAndFormatYAML(traefikConfig);
			if (!valid) {
				form.setError("traefikConfig", {
					type: "manual",
					message: error || "Invalid YAML",
				});
				return;
			}
		}
		await mutateAsync({ applicationId, traefikConfig })
			.then(async () => {
				notify("success", { header: "Traefik config updated" });
				await refetch();
				setOpen(false);
				setSkipYamlValidation(false);
			})
			.catch(() => {
				notify("error", { header: "Error updating the Traefik config" });
			});
	});

	if (!canWrite) return null;

	return (
		<>
			<Button onClick={() => setOpen(true)}>Modify</Button>
			<Modal
				visible={open}
				onDismiss={close}
				size="large"
				header="Update Traefik config"
				footer={
					<ModalFooter
						onCancel={close}
						primaryLabel="Update"
						onPrimary={onSubmit}
						loading={isPending}
					/>
				}
			>
				<SpaceBetween size="m">
					{isError && <Alert type="error">{error?.message}</Alert>}
					<Controller
						control={form.control}
						name="traefikConfig"
						render={({ field, fieldState }) => (
							<FormField
								label="Traefik config"
								stretch
								errorText={
									fieldState.error?.message && (
										<pre className="whitespace-pre-wrap">
											{fieldState.error.message}
										</pre>
									)
								}
							>
								<CodeEditor
									lineWrapping
									wrapperClassName="h-140 font-mono"
									placeholder={PLACEHOLDER}
									value={field.value}
									onChange={(value) => {
										field.onChange(value);
										form.clearErrors("traefikConfig");
									}}
								/>
							</FormField>
						)}
					/>
					<Checkbox
						checked={skipYamlValidation}
						onChange={({ detail }) => setSkipYamlValidation(detail.checked)}
						description="Lets you save configs that use Go templating, such as {{range}}."
					>
						Skip YAML validation
					</Checkbox>
				</SpaceBetween>
			</Modal>
		</>
	);
};
