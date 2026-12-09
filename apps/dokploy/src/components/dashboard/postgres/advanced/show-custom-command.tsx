import Alert from "@cloudscape-design/components/alert";
import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfInput } from "~/components/kit/rhf";
import { api } from "~/utils/api";
import type { ServiceType } from "../../application/advanced/show-resources";

const getPostgresMountPath = (dockerImage: string): string => {
	const versionMatch = dockerImage.match(/postgres:(\d+)/);
	if (versionMatch?.[1]) {
		const version = Number.parseInt(versionMatch[1], 10);
		if (version >= 18) {
			return `/var/lib/postgresql/${version}/docker`;
		}
	}
	return "/var/lib/postgresql/data";
};

const POSTGRES_DATA_PATH_REGEX = /^\/var\/lib\/postgresql(\/|$)/;

const addDockerImage = z.object({
	dockerImage: z.string().min(1, "Docker image is required"),
	command: z.string(),
	args: z
		.array(
			z.object({
				value: z.string().min(1, "Argument cannot be empty"),
			}),
		)
		.optional(),
});

interface Props {
	id: string;
	type: Exclude<ServiceType, "application">;
}

type AddDockerImage = z.infer<typeof addDockerImage>;
export const ShowCustomCommand = ({ id, type }: Props) => {
	const queryMap = {
		postgres: () =>
			api.postgres.one.useQuery({ postgresId: id }, { enabled: !!id }),
		redis: () => api.redis.one.useQuery({ redisId: id }, { enabled: !!id }),
		mysql: () => api.mysql.one.useQuery({ mysqlId: id }, { enabled: !!id }),
		libsql: () => api.libsql.one.useQuery({ libsqlId: id }, { enabled: !!id }),
		mariadb: () =>
			api.mariadb.one.useQuery({ mariadbId: id }, { enabled: !!id }),
		application: () =>
			api.application.one.useQuery({ applicationId: id }, { enabled: !!id }),
		mongo: () => api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id }),
	};
	const { data, refetch } = queryMap[type]
		? queryMap[type]()
		: api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id });

	const mutationMap = {
		postgres: () => api.postgres.update.useMutation(),
		redis: () => api.redis.update.useMutation(),
		mysql: () => api.mysql.update.useMutation(),
		libsql: () => api.libsql.update.useMutation(),
		mariadb: () => api.mariadb.update.useMutation(),
		application: () => api.application.update.useMutation(),
		mongo: () => api.mongo.update.useMutation(),
	};

	const { mutateAsync } = mutationMap[type]
		? mutationMap[type]()
		: api.mongo.update.useMutation();

	const form = useForm<AddDockerImage>({
		defaultValues: {
			dockerImage: "",
			command: "",
			args: [],
		},
		resolver: zodResolver(addDockerImage),
	});

	const { fields, append, remove } = useFieldArray({
		control: form.control,
		name: "args",
	});

	useEffect(() => {
		if (data) {
			form.reset({
				dockerImage: data.dockerImage,
				command: data.command || "",
				args: (data as any).args?.map((arg: string) => ({ value: arg })) || [],
			});
		}
	}, [data, form]);

	const dockerImage = form.watch("dockerImage");

	const mountPathWarning = (() => {
		if (type !== "postgres" || !dockerImage) return null;
		const mounts = data && "mounts" in data ? data.mounts : [];
		const dataMounts = mounts.filter(
			(mount) =>
				mount.type === "volume" &&
				POSTGRES_DATA_PATH_REGEX.test(mount.mountPath),
		);
		if (dataMounts.length === 0) return null;
		const expectedPath = getPostgresMountPath(dockerImage);
		if (dataMounts.some((mount) => mount.mountPath === expectedPath)) {
			return null;
		}
		return {
			expectedPath,
			currentPath: dataMounts.map((mount) => mount.mountPath).join(", "),
		};
	})();

	const onSubmit = async (formData: AddDockerImage) => {
		await mutateAsync({
			mongoId: id || "",
			postgresId: id || "",
			redisId: id || "",
			mysqlId: id || "",
			libsqlId: id || "",
			mariadbId: id || "",
			dockerImage: formData?.dockerImage,
			command: formData?.command,
			args: formData?.args?.map((arg) => arg.value).filter(Boolean),
		})
			.then(async () => {
				notify("success", { header: "Saved the image and command" });
				await refetch();
			})
			.catch((error: unknown) => {
				notify("error", {
					header: "Couldn't save the image and command",
					content: error instanceof Error ? error.message : undefined,
				});
			});
	};
	const submit = form.handleSubmit(onSubmit);

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void submit();
			}}
		>
			<Form
				actions={
					<Button
						variant="primary"
						formAction="submit"
						loading={form.formState.isSubmitting}
					>
						Save
					</Button>
				}
			>
				<Container
					header={
						<Header
							variant="h2"
							description="The image the container runs, and the command and arguments it starts with."
						>
							Image and command
						</Header>
					}
				>
					<SpaceBetween size="l">
						<RhfInput
							control={form.control}
							name="dockerImage"
							label="Docker image"
							placeholder="postgres:18"
						/>
						{mountPathWarning && (
							<Alert type="warning">
								This image expects its data directory under{" "}
								<Box variant="code">{mountPathWarning.expectedPath}</Box>, but
								this database's volume is mounted at{" "}
								<Box variant="code">{mountPathWarning.currentPath}</Box>.
								Changing the image doesn't migrate existing data, so Postgres
								may crash-loop or start with an empty database. Adjust the
								volume mount path under Volumes, or keep a compatible image,
								before saving.
							</Alert>
						)}
						<RhfInput
							control={form.control}
							name="command"
							label="Command"
							optional
							placeholder={
								type === "libsql"
									? "sqld --db-path iku.db --http-listen-addr 0.0.0.0:8080 --grpc-listen-addr 0.0.0.0:5001 --admin-listen-addr 0.0.0.0:5000"
									: "Custom command"
							}
						/>
						<FormField label="Arguments" stretch>
							<AttributeEditor
								items={fields}
								onAddButtonClick={() => append({ value: "" })}
								onRemoveButtonClick={({ detail }) => remove(detail.itemIndex)}
								addButtonText="Add argument"
								removeButtonText="Remove"
								empty="No arguments."
								definition={[
									{
										label: "Value",
										control: (_item, index) => (
											<Controller
												control={form.control}
												name={`args.${index}.value`}
												render={({ field, fieldState }) => (
													<Input
														value={field.value ?? ""}
														onChange={({ detail }) =>
															field.onChange(detail.value)
														}
														onBlur={field.onBlur}
														invalid={!!fieldState.error}
														placeholder={
															index === 0 ? "-c" : "redis-server --port 6379"
														}
													/>
												)}
											/>
										),
										errorText: (_item, index) =>
											form.formState.errors.args?.[index]?.value?.message,
									},
								]}
							/>
						</FormField>
					</SpaceBetween>
				</Container>
			</Form>
		</form>
	);
};
