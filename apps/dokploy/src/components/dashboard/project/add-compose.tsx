import Alert from "@cloudscape-design/components/alert";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect, RhfTextarea } from "~/components/kit/rhf";
import { slugify } from "~/lib/slug";
import { api } from "~/utils/api";
import { APP_NAME_MESSAGE, APP_NAME_REGEX } from "~/utils/schema";
import { NameField, ServerField, toServerId } from "./new-service-fields";

const AddComposeSchema = z.object({
	composeType: z.enum(["docker-compose", "stack"]).optional(),
	name: z.string().min(1, {
		message: "Name is required",
	}),
	appName: z
		.string()
		.min(1, {
			message: "App name is required",
		})
		.regex(APP_NAME_REGEX, {
			message: APP_NAME_MESSAGE,
		}),
	description: z.string().optional(),
	serverId: z.string().optional(),
});

type AddCompose = z.infer<typeof AddComposeSchema>;

interface Props {
	environmentId: string;
	projectName?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export const AddCompose = ({
	environmentId,
	projectName,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const slug = slugify(projectName);
	const { mutateAsync, error, isError, reset } =
		api.compose.create.useMutation();

	const form = useForm<AddCompose>({
		defaultValues: {
			name: "",
			description: "",
			composeType: "docker-compose",
			appName: `${slug}-`,
		},
		resolver: zodResolver(AddComposeSchema),
	});

	useEffect(() => {
		if (!open) return;
		form.reset({
			name: "",
			description: "",
			composeType: "docker-compose",
			appName: `${slug}-`,
		});
		reset();
	}, [open, form, slug, reset]);

	const onSubmit = async (data: AddCompose) => {
		await mutateAsync({
			name: data.name,
			description: data.description,
			environmentId,
			composeType: data.composeType,
			appName: data.appName,
			serverId: toServerId(data.serverId),
		})
			.then(async () => {
				notify("success", { header: `Compose ${data.name} created` });
				onOpenChange(false);
				await utils.environment.one.invalidate({ environmentId });
				await utils.project.all.invalidate();
			})
			.catch(() => {});
	};

	return (
		<Modal
			visible={open}
			onDismiss={() => onOpenChange(false)}
			header={
				<Header description="Run a Docker Compose file or Swarm stack.">
					Create compose
				</Header>
			}
			footer={
				<ModalFooter
					onCancel={() => onOpenChange(false)}
					primaryLabel="Create compose"
					onPrimary={form.handleSubmit(onSubmit)}
					loading={form.formState.isSubmitting}
				/>
			}
		>
			<form onSubmit={form.handleSubmit(onSubmit)}>
				<SpaceBetween size="l">
					{isError && (
						<Alert type="error" header="Couldn't create the compose">
							{error?.message}
						</Alert>
					)}
					<NameField
						control={form.control}
						setValue={form.setValue}
						projectSlug={slug}
						placeholder="Frontend"
					/>
					<ServerField control={form.control} name="serverId" />
					<RhfInput
						control={form.control}
						name="appName"
						label="App name"
						description="The name of the Docker service."
					/>
					<RhfSelect
						control={form.control}
						name="composeType"
						label="Compose type"
						options={[
							{ value: "docker-compose", label: "Docker Compose" },
							{ value: "stack", label: "Stack" },
						]}
					/>
					<RhfTextarea
						control={form.control}
						name="description"
						label="Description"
						optional
					/>
				</SpaceBetween>
			</form>
		</Modal>
	);
};
