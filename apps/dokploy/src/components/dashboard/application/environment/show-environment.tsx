import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfToggle } from "~/components/kit/rhf";
import { useEnvCompletionSource } from "~/components/shared/env-autocomplete";
import { api } from "~/utils/api";
import type { ServiceType } from "../advanced/show-resources";
import { SecretsEditor } from "./show";

const addEnvironmentSchema = z.object({
	environment: z.string(),
	createEnvFile: z.boolean(),
});

type EnvironmentSchema = z.infer<typeof addEnvironmentSchema>;

interface Props {
	id: string;
	type: Exclude<ServiceType | "compose", "application">;
}

export const ShowEnvironment = ({ id, type }: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canWrite = permissions?.envVars.write ?? false;
	const queryMap = {
		compose: () =>
			api.compose.one.useQuery({ composeId: id }, { enabled: !!id }),
		libsql: () => api.libsql.one.useQuery({ libsqlId: id }, { enabled: !!id }),
		mariadb: () =>
			api.mariadb.one.useQuery({ mariadbId: id }, { enabled: !!id }),
		mongo: () => api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id }),
		mysql: () => api.mysql.one.useQuery({ mysqlId: id }, { enabled: !!id }),
		postgres: () =>
			api.postgres.one.useQuery({ postgresId: id }, { enabled: !!id }),
		redis: () => api.redis.one.useQuery({ redisId: id }, { enabled: !!id }),
	};
	const { data, refetch } = queryMap[type]
		? queryMap[type]()
		: api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id });
	const completionSource = useEnvCompletionSource({
		projectEnv: data?.environment?.project?.env,
		environmentEnv: data?.environment?.env,
		projectId: data?.environment?.projectId,
		environmentId: data?.environment?.environmentId,
	});

	const mutationMap = {
		compose: () => api.compose.saveEnvironment.useMutation(),
		libsql: () => api.libsql.saveEnvironment.useMutation(),
		mariadb: () => api.mariadb.saveEnvironment.useMutation(),
		mongo: () => api.mongo.saveEnvironment.useMutation(),
		mysql: () => api.mysql.saveEnvironment.useMutation(),
		postgres: () => api.postgres.saveEnvironment.useMutation(),
		redis: () => api.redis.saveEnvironment.useMutation(),
	};
	const { mutateAsync, isPending } = mutationMap[type]
		? mutationMap[type]()
		: api.mongo.saveEnvironment.useMutation();

	const form = useForm<EnvironmentSchema>({
		defaultValues: {
			environment: "",
			createEnvFile: true,
		},
		resolver: zodResolver(addEnvironmentSchema),
	});

	const currentEnvironment = form.watch("environment");
	const currentCreateEnvFile = form.watch("createEnvFile");
	const composeData =
		type === "compose"
			? (data as { createEnvFile?: boolean; sourceType?: string } | undefined)
			: undefined;

	const showCreateEnvFileToggle =
		type === "compose" &&
		(composeData?.sourceType !== "raw" || composeData?.createEnvFile === false);
	const hasChanges =
		currentEnvironment !== (data?.env || "") ||
		(showCreateEnvFileToggle &&
			currentCreateEnvFile !== (composeData?.createEnvFile ?? true));

	useEffect(() => {
		if (data) {
			form.reset({
				environment: data.env || "",
				createEnvFile: composeData?.createEnvFile ?? true,
			});
		}
	}, [data, form]);

	const onSubmit = async (formData: EnvironmentSchema) => {
		mutateAsync({
			composeId: id || "",
			libsqlId: id || "",
			mariadbId: id || "",
			mongoId: id || "",
			mysqlId: id || "",
			postgresId: id || "",
			redisId: id || "",
			env: formData.environment,
			...(type === "compose" && {
				createEnvFile: formData.createEnvFile,
			}),
		})
			.then(async () => {
				notify("success", { header: "Environment saved" });
				await refetch();
			})
			.catch(() => {
				notify("error", { header: "Couldn't save the environment" });
			});
	};

	const handleCancel = () => {
		form.reset({
			environment: data?.env || "",
			createEnvFile: composeData?.createEnvFile ?? true,
		});
	};

	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.code === "KeyS" && !isPending) {
				e.preventDefault();
				form.handleSubmit(onSubmit)();
			}
		};

		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [form, onSubmit, isPending]);

	return (
		<form
			id="hook-form"
			onSubmit={(event) => {
				event.preventDefault();
				void form.handleSubmit(onSubmit)();
			}}
		>
			<Form
				actions={
					canWrite && (
						<SpaceBetween direction="horizontal" size="xs">
							{hasChanges && (
								<Button variant="link" onClick={handleCancel}>
									Cancel
								</Button>
							)}
							<Button
								variant="primary"
								loading={isPending}
								disabled={!hasChanges}
								onClick={() => void form.handleSubmit(onSubmit)()}
							>
								Save
							</Button>
						</SpaceBetween>
					)
				}
			>
				<Container
					header={
						<Header
							variant="h2"
							description="Environment variables available to this service."
							actions={
								hasChanges && (
									<StatusIndicator type="warning">
										Unsaved changes
									</StatusIndicator>
								)
							}
						>
							Environment
						</Header>
					}
				>
					<SpaceBetween size="l">
						<Controller
							control={form.control}
							name="environment"
							render={({ field }) => (
								<SecretsEditor
									title="Environment variables"
									description="One KEY=value per line."
									value={field.value ?? ""}
									onChange={(next) => field.onChange(next)}
									placeholder={["NODE_ENV=production", "PORT=3000"].join("\n")}
									completionSource={completionSource}
									vault={{
										projectId: data?.environment?.projectId,
										environmentId: data?.environment?.environmentId,
									}}
									lineWrapping={false}
									className="font-mono"
									wrapperClassName="compose-file-editor"
								/>
							)}
						/>
						{showCreateEnvFileToggle && (
							<RhfToggle
								control={form.control}
								name="createEnvFile"
								label="Create environment file"
								description="Writes a .env file next to your compose file on every deploy. Turn this off to keep a .env from the repository; the variables above are then ignored. Takes effect on the next deploy."
								disabled={!canWrite}
							/>
						)}
					</SpaceBetween>
				</Container>
			</Form>
		</form>
	);
};
