import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import type { CompletionSource } from "@codemirror/autocomplete";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { Eye, EyeOff } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { type Control, Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfToggle } from "~/components/kit/rhf";
import { CodeEditor } from "~/components/shared/code-editor";
import { useEnvCompletionSource } from "~/components/shared/env-autocomplete";
import { VaultImportDialog } from "~/components/shared/vault-import-dialog";
import { api } from "~/utils/api";

const addEnvironmentSchema = z.object({
	env: z.string(),
	buildArgs: z.string(),
	buildSecrets: z.string(),
	createEnvFile: z.boolean(),
});

type EnvironmentSchema = z.infer<typeof addEnvironmentSchema>;

interface Props {
	applicationId: string;
}

/** Masked by default; masking also locks the editor so values aren't edited blind. */
export const SecretsEditor = ({
	title,
	description,
	value,
	onChange,
	placeholder,
	completionSource,
	vault,
	lineWrapping = true,
	className = "h-96 font-mono",
	wrapperClassName,
}: {
	title: string;
	description: ReactNode;
	value: string;
	onChange: (value: string) => void;
	placeholder: string;
	completionSource?: CompletionSource;
	vault?: { projectId?: string; environmentId?: string };
	lineWrapping?: boolean;
	className?: string;
	wrapperClassName?: string;
}) => {
	const [masked, setMasked] = useState(true);
	return (
		<SpaceBetween size="s">
			<Header
				variant="h3"
				description={description}
				actions={
					<SpaceBetween direction="horizontal" size="xs">
						{vault && (
							<VaultImportDialog
								projectId={vault.projectId}
								environmentId={vault.environmentId}
								currentEnv={value}
								onImport={onChange}
							/>
						)}
						<Button
							iconSvg={masked ? <Eye /> : <EyeOff />}
							onClick={() => setMasked((m) => !m)}
						>
							{masked ? "Show values" : "Hide values"}
						</Button>
					</SpaceBetween>
				}
			>
				{title}
			</Header>
			<CodeEditor
				style={
					{
						WebkitTextSecurity: masked ? "disc" : null,
					} as CSSProperties
				}
				language="properties"
				completionSource={completionSource}
				disabled={masked}
				lineWrapping={lineWrapping}
				placeholder={placeholder}
				className={className}
				wrapperClassName={wrapperClassName}
				value={value}
				onChange={onChange}
			/>
		</SpaceBetween>
	);
};

const SecretsField = ({
	control,
	name,
	...props
}: {
	control: Control<EnvironmentSchema>;
	name: "env" | "buildArgs" | "buildSecrets";
} & Omit<Parameters<typeof SecretsEditor>[0], "value" | "onChange">) => (
	<Controller
		control={control}
		name={name}
		render={({ field }) => (
			<SecretsEditor
				{...props}
				value={field.value ?? ""}
				onChange={(next) => field.onChange(next)}
			/>
		)}
	/>
);

export const ShowEnvironment = ({ applicationId }: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canWrite = permissions?.envVars.write ?? false;
	const utils = api.useUtils();
	const { mutateAsync, isPending } =
		api.application.saveEnvironment.useMutation();

	const { data, refetch } = api.application.one.useQuery(
		{
			applicationId,
		},
		{
			enabled: !!applicationId,
		},
	);

	const completionSource = useEnvCompletionSource({
		projectEnv: data?.environment?.project?.env,
		environmentEnv: data?.environment?.env,
		projectId: data?.environment?.projectId,
		environmentId: data?.environment?.environmentId,
	});

	const form = useForm<EnvironmentSchema>({
		defaultValues: {
			env: "",
			buildArgs: "",
			buildSecrets: "",
			createEnvFile: true,
		},
		resolver: zodResolver(addEnvironmentSchema),
	});

	const currentEnv = form.watch("env");
	const currentBuildArgs = form.watch("buildArgs");
	const currentBuildSecrets = form.watch("buildSecrets");
	const currentCreateEnvFile = form.watch("createEnvFile");
	const { isDirty } = form.formState;
	const hasChanges =
		currentEnv !== (data?.env || "") ||
		currentBuildArgs !== (data?.buildArgs || "") ||
		currentBuildSecrets !== (data?.buildSecrets || "") ||
		currentCreateEnvFile !== (data?.createEnvFile ?? true);

	// Skip reset while editing so background refetches don't wipe edits
	useEffect(() => {
		if (data && !isDirty) {
			form.reset({
				env: data.env || "",
				buildArgs: data.buildArgs || "",
				buildSecrets: data.buildSecrets || "",
				createEnvFile: data.createEnvFile ?? true,
			});
		}
	}, [data, isDirty, form]);

	const onSubmit = async (formData: EnvironmentSchema) => {
		mutateAsync({
			env: formData.env,
			buildArgs: formData.buildArgs,
			buildSecrets: formData.buildSecrets,
			createEnvFile: formData.createEnvFile,
			applicationId,
		})
			.then(async () => {
				notify("success", { header: "Environment saved" });
				// Otherwise the reset effect re-applies the pre-save cached value
				utils.application.one.setData({ applicationId }, (prev) =>
					prev ? { ...prev, ...formData } : prev,
				);
				form.reset(formData);
				await refetch();
			})
			.catch(() => {
				notify("error", { header: "Couldn't save the environment" });
			});
	};

	const handleCancel = () => {
		form.reset({
			env: data?.env || "",
			buildArgs: data?.buildArgs || "",
			buildSecrets: data?.buildSecrets || "",
			createEnvFile: data?.createEnvFile ?? true,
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

	const isDockerfile = data?.buildType === "dockerfile";

	return (
		<form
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
							description="Environment variables available to your application."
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
					<SpaceBetween size="xl">
						<SecretsField
							control={form.control}
							name="env"
							title="Environment variables"
							description="Available to the running container."
							placeholder={["NODE_ENV=production", "PORT=3000"].join("\n")}
							completionSource={completionSource}
							vault={{
								projectId: data?.environment?.projectId,
								environmentId: data?.environment?.environmentId,
							}}
						/>
						{isDockerfile && (
							<SecretsField
								control={form.control}
								name="buildArgs"
								title="Build-time arguments"
								description={
									<>
										Available only while building.{" "}
										<Link
											href="https://docs.docker.com/build/building/variables/"
											external
											fontSize="inherit"
										>
											Learn more
										</Link>
									</>
								}
								placeholder="NPM_TOKEN=xyz"
								completionSource={completionSource}
								vault={{}}
							/>
						)}
						{isDockerfile && (
							<SecretsField
								control={form.control}
								name="buildSecrets"
								title="Build-time secrets"
								description={
									<>
										For sensitive values; available only while building.{" "}
										<Link
											href="https://docs.docker.com/build/building/secrets/"
											external
											fontSize="inherit"
										>
											Learn more
										</Link>
									</>
								}
								placeholder="NPM_TOKEN=xyz"
								completionSource={completionSource}
								vault={{}}
							/>
						)}
						{isDockerfile && (
							<RhfToggle
								control={form.control}
								name="createEnvFile"
								label="Create environment file"
								description="Writes a .env file next to your Dockerfile during the build. Turn this off if you don't want one generated."
								disabled={!canWrite}
							/>
						)}
					</SpaceBetween>
				</Container>
			</Form>
		</form>
	);
};
