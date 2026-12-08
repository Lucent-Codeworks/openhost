import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Toggle from "@cloudscape-design/components/toggle";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect, RhfToggle } from "~/components/kit/rhf";
import { TokenListField } from "~/components/kit/token-list-field";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";
import { SecretsEditor } from "../environment/show";

const schema = z
	.object({
		env: z.string(),
		buildArgs: z.string(),
		buildSecrets: z.string(),
		wildcardDomain: z.string(),
		port: z.number(),
		previewLimit: z.number(),
		previewLabels: z.array(z.string()).optional(),
		previewHttps: z.boolean(),
		previewPath: z.string(),
		previewCertificateType: z.enum(["letsencrypt", "none", "custom"]),
		previewCustomCertResolver: z.string().optional(),
		previewRequireCollaboratorPermissions: z.boolean(),
	})
	.superRefine((input, ctx) => {
		if (
			input.previewCertificateType === "custom" &&
			!input.previewCustomCertResolver
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["previewCustomCertResolver"],
				message: "Required",
			});
		}
	});

type Schema = z.infer<typeof schema>;

interface Props {
	applicationId: string;
	/** Replaces the default button, e.g. with a console action. */
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const ShowPreviewSettings = ({
	applicationId,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const { mutateAsync: updateApplication, isPending } =
		api.application.update.useMutation();
	const toggleActive = api.application.update.useMutation();
	const { data, refetch } = api.application.one.useQuery({ applicationId });
	const setPreviewSso = api.forwardAuth.setPreviewEnabled.useMutation();

	const form = useForm<Schema>({
		defaultValues: {
			env: "",
			buildArgs: "",
			buildSecrets: "",
			wildcardDomain: "*.sslip.io",
			port: 3000,
			previewLimit: 3,
			previewLabels: [],
			previewHttps: false,
			previewPath: "/",
			previewCertificateType: "none",
			previewRequireCollaboratorPermissions: true,
		},
		resolver: zodResolver(schema),
	});
	const [previewHttps, certificateType, wildcardDomain] = useWatch({
		control: form.control,
		name: ["previewHttps", "previewCertificateType", "wildcardDomain"],
	});
	const isSslip = wildcardDomain?.includes("sslip.io") || false;

	useEffect(() => {
		if (data && visible)
			form.reset({
				env: data.previewEnv || "",
				buildArgs: data.previewBuildArgs || "",
				buildSecrets: data.previewBuildSecrets || "",
				wildcardDomain: data.previewWildcard || "*.sslip.io",
				port: data.previewPort || 3000,
				previewLabels: data.previewLabels || [],
				previewLimit: data.previewLimit || 3,
				previewHttps: data.previewHttps || false,
				previewPath: data.previewPath || "/",
				previewCertificateType: data.previewCertificateType || "none",
				previewCustomCertResolver: data.previewCustomCertResolver || "",
				previewRequireCollaboratorPermissions:
					data.previewRequireCollaboratorPermissions ?? true,
			});
	}, [data, visible]);

	const onSubmit = form.handleSubmit(async (formData) => {
		await updateApplication({
			applicationId,
			previewEnv: formData.env,
			previewBuildArgs: formData.buildArgs,
			previewBuildSecrets: formData.buildSecrets,
			previewWildcard: formData.wildcardDomain,
			previewPort: formData.port,
			previewLabels: formData.previewLabels,
			previewLimit: formData.previewLimit,
			previewHttps: formData.previewHttps,
			previewPath: formData.previewPath,
			previewCertificateType: formData.previewCertificateType,
			previewCustomCertResolver: formData.previewCustomCertResolver,
			previewRequireCollaboratorPermissions:
				formData.previewRequireCollaboratorPermissions,
		})
			.then(() => {
				notify("success", { header: "Preview settings saved" });
				setVisible(false);
			})
			.catch((error) =>
				notify("error", {
					header: "Error saving preview settings",
					content: error.message,
				}),
			);
	});

	const setActive = (checked: boolean) =>
		toggleActive
			.mutateAsync({ applicationId, isPreviewDeploymentsActive: checked })
			.then(() => {
				refetch();
				notify("success", {
					header: checked
						? "Preview deployments enabled"
						: "Preview deployments disabled",
				});
			})
			.catch((error) =>
				notify("error", {
					header: "Error updating preview deployments",
					content: error.message,
				}),
			);

	const setSso = (checked: boolean) =>
		setPreviewSso
			.mutateAsync({ applicationId, enabled: checked })
			.then(() => {
				refetch();
				notify("success", {
					header: checked
						? "SSO enabled for preview deployments"
						: "SSO disabled for preview deployments",
				});
			})
			.catch((error) =>
				notify("error", {
					header: "Error updating SSO",
					content: error.message,
				}),
			);

	const isDockerfile = data?.buildType === "dockerfile";

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			) : (
				open === undefined && (
					<Button onClick={() => setVisible(true)}>Settings</Button>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size="large"
				header="Preview deployment settings"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Save"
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
					<SpaceBetween size="l">
						<ColumnLayout columns={2}>
							<FormField description="Saved immediately. Each pull request gets its own deployment.">
								<Toggle
									checked={data?.isPreviewDeploymentsActive ?? false}
									disabled={toggleActive.isPending}
									onChange={({ detail }) => setActive(detail.checked)}
								>
									Enable preview deployments
								</Toggle>
							</FormField>
							<FormField description="Saved immediately. Visitors sign in with your identity provider.">
								<Toggle
									checked={data?.previewForwardAuthEnabled ?? false}
									disabled={setPreviewSso.isPending}
									onChange={({ detail }) => setSso(detail.checked)}
								>
									Protect previews with SSO
								</Toggle>
							</FormField>
						</ColumnLayout>
						{isSslip && (
							<Alert type="info">
								sslip.io is a public service without HTTPS, so the HTTPS and
								certificate options have no effect with it.
							</Alert>
						)}
						<ColumnLayout columns={2}>
							<RhfInput
								control={form.control}
								name="wildcardDomain"
								label="Wildcard domain"
								placeholder="*.sslip.io"
							/>
							<RhfInput
								control={form.control}
								name="previewPath"
								label="Path"
								placeholder="/"
							/>
							<RhfInput
								control={form.control}
								name="port"
								label="Container port"
								type="number"
								placeholder="3000"
							/>
							<RhfInput
								control={form.control}
								name="previewLimit"
								label="Preview limit"
								description="The most preview deployments kept at once."
								type="number"
								placeholder="3"
							/>
						</ColumnLayout>
						<Controller
							control={form.control}
							name="previewLabels"
							render={({ field, fieldState }) => (
								<TokenListField
									value={field.value}
									onChange={field.onChange}
									errorText={fieldState.error?.message}
									label={
										<span>
											Pull request labels <i>- optional</i>
										</span>
									}
									description="Only pull requests with one of these labels get a preview."
									placeholder="needs-review"
									emptyText="No labels. Every pull request gets a preview."
								/>
							)}
						/>
						<ColumnLayout columns={2}>
							<RhfToggle
								control={form.control}
								name="previewHttps"
								label="HTTPS"
								description="Provision a certificate for preview domains."
							/>
							{previewHttps && (
								<RhfSelect
									control={form.control}
									name="previewCertificateType"
									label="Certificate provider"
									options={[
										{ label: "None", value: "none" },
										{ label: "Let's Encrypt", value: "letsencrypt" },
										{ label: "Custom resolver", value: "custom" },
									]}
								/>
							)}
							{previewHttps && certificateType === "custom" && (
								<RhfInput
									control={form.control}
									name="previewCustomCertResolver"
									label="Certificate resolver"
									placeholder="my-custom-resolver"
								/>
							)}
						</ColumnLayout>
						<RhfToggle
							control={form.control}
							name="previewRequireCollaboratorPermissions"
							label="Require collaborator permissions"
							description="Only pull requests from users with the Admin, Maintain or Write role get a preview."
						/>
						<Controller
							control={form.control}
							name="env"
							render={({ field }) => (
								<SecretsEditor
									title="Environment variables"
									description="Added to every preview deployment."
									value={field.value}
									onChange={field.onChange}
									placeholder={"NODE_ENV=production\nPORT=3000"}
								/>
							)}
						/>
						{isDockerfile && (
							<Controller
								control={form.control}
								name="buildArgs"
								render={({ field }) => (
									<SecretsEditor
										title="Build arguments"
										description={
											<>
												Available only at build time.{" "}
												<Link
													external
													href="https://docs.docker.com/build/building/variables/"
												>
													Docker docs
												</Link>
											</>
										}
										value={field.value}
										onChange={field.onChange}
										placeholder="NPM_TOKEN=xyz"
									/>
								)}
							/>
						)}
						{isDockerfile && (
							<Controller
								control={form.control}
								name="buildSecrets"
								render={({ field }) => (
									<SecretsEditor
										title="Build secrets"
										description={
											<>
												For sensitive values, available only at build time.{" "}
												<Link
													external
													href="https://docs.docker.com/build/building/secrets/"
												>
													Docker docs
												</Link>
											</>
										}
										value={field.value}
										onChange={field.onChange}
										placeholder="NPM_TOKEN=xyz"
									/>
								)}
							/>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
