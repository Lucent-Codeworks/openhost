import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type z from "zod";
import { domain } from "@/server/db/validations/domain";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect, RhfToggle } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

type Domain = z.infer<typeof domain>;

const CERTIFICATE_OPTIONS = [
	{ value: "none", label: "None" },
	{ value: "letsencrypt", label: "Let's Encrypt" },
];

interface Props {
	previewDeploymentId: string;
	domainId?: string;
	children?: React.ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const AddPreviewDomain = ({
	previewDeploymentId,
	domainId = "",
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
	const utils = api.useUtils();
	const { data, refetch } = api.domain.one.useQuery(
		{ domainId },
		{ enabled: !!domainId },
	);

	const { data: previewDeployment } = api.previewDeployment.one.useQuery(
		{ previewDeploymentId },
		{ enabled: !!previewDeploymentId },
	);

	const { mutateAsync, isError, error, isPending } = domainId
		? api.domain.update.useMutation()
		: api.domain.create.useMutation();

	const { mutateAsync: generateDomain, isPending: isLoadingGenerate } =
		api.domain.generateDomain.useMutation();

	const { data: domainRestriction, isPending: restrictionPending } =
		api.domain.restriction.useQuery(undefined, { enabled: isOpen });

	const form = useForm<Domain>({
		resolver: zodResolver(domain),
	});

	const host = form.watch("host");
	const https = form.watch("https");
	const isTraefikMeDomain = host?.includes("sslip.io") || false;

	useEffect(() => {
		if (data) {
			form.reset({
				...data,
				path: data?.path || undefined,
				port: data?.port || undefined,
				customCertResolver: data?.customCertResolver || undefined,
			});
		}

		if (!domainId) {
			form.reset({});
		}
	}, [form, form.reset, data, isOpen]);

	useEffect(() => {
		if (
			isOpen &&
			!domainId &&
			domainRestriction?.requireHttps &&
			!form.getFieldState("https").isDirty
		) {
			form.setValue("https", true);
			form.setValue("certificateType", "letsencrypt");
		}
	}, [form, isOpen, domainId, domainRestriction]);

	const onSubmit = form.handleSubmit(async (values: Domain) => {
		await mutateAsync({
			domainId,
			previewDeploymentId,
			...values,
		})
			.then(async () => {
				notify("success", {
					header: domainId ? "Updated the domain" : "Created the domain",
				});
				await utils.previewDeployment.all.invalidate({
					applicationId: previewDeployment?.applicationId,
				});

				if (domainId) {
					refetch();
				}
				setIsOpen(false);
			})
			.catch(() => {
				// The mutation error is shown in the modal.
			});
	});

	return (
		<>
			{children && <Trigger onOpen={() => setIsOpen(true)}>{children}</Trigger>}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				size="medium"
				header={domainId ? "Edit domain" : "Add domain"}
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel={domainId ? "Save changes" : "Add domain"}
						onPrimary={() => void onSubmit()}
						loading={isPending}
					/>
				}
			>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void onSubmit();
					}}
				>
					<SpaceBetween size="l">
						{isError && (
							<Alert
								type="error"
								header={
									domainId
										? "Couldn't update the domain"
										: "Couldn't create the domain"
								}
							>
								{error?.message}
							</Alert>
						)}
						{isTraefikMeDomain && (
							<Alert type="info">
								sslip.io is a public HTTP service and doesn't support HTTPS.
								HTTPS and certificate options have no effect.
							</Alert>
						)}
						<Controller
							control={form.control}
							name="host"
							render={({ field, fieldState }) => (
								<FormField
									label="Host"
									errorText={fieldState.error?.message}
									constraintText={
										domainRestriction
											? `Allowed: ${domainRestriction.patterns.join(", ")}${
													domainRestriction.requireHttps
														? " (HTTPS required)"
														: ""
												}`
											: undefined
									}
									secondaryControl={
										!restrictionPending && !domainRestriction ? (
											<Button
												formAction="none"
												iconName="gen-ai"
												loading={isLoadingGenerate}
												onClick={() => {
													generateDomain({
														appName: previewDeployment?.appName || "",
														serverId:
															previewDeployment?.application?.serverId || "",
													})
														.then((generated) => {
															field.onChange(generated);
														})
														.catch((err) => {
															notify("error", {
																header: "Couldn't generate a domain",
																content: err.message,
															});
														});
												}}
											>
												Generate sslip.io domain
											</Button>
										) : undefined
									}
									stretch
								>
									<Input
										value={field.value ?? ""}
										onChange={({ detail }) => field.onChange(detail.value)}
										onBlur={field.onBlur}
										placeholder="api.example.com"
										invalid={!!fieldState.error}
									/>
								</FormField>
							)}
						/>
						<RhfInput
							control={form.control}
							name="path"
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
						<RhfToggle
							control={form.control}
							name="https"
							label="HTTPS"
							description="Automatically provision an SSL certificate."
						/>
						{https && (
							<RhfSelect
								control={form.control}
								name="certificateType"
								label="Certificate provider"
								placeholder="Choose a certificate provider"
								options={CERTIFICATE_OPTIONS}
							/>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
