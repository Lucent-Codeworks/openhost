import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	INVALID_HOSTNAME_MESSAGE,
	VALID_HOSTNAME_REGEX,
} from "@dokploy/server/utils/hostname-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import z from "zod";
import { notify } from "~/components/console/notify";
import { useFollow } from "~/components/console/use-follow";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect, RhfToggle } from "~/components/kit/rhf";
import { TokenListField } from "~/components/kit/token-list-field";
import { Trigger } from "~/components/kit/trigger";
import { ComposeServiceField } from "~/components/shared/compose-service-field";
import { api } from "~/utils/api";
import { showCertificateConflictsHint } from "../../settings/servers/actions/fix-certificate-conflicts";
import { COMPOSE_REDEPLOY_TOAST, ComposeRedeployAlert } from "./redeploy-hint";

export type CacheType = "fetch" | "cache";

export const domain = z
	.object({
		host: z
			.string()
			.min(1, { message: "Add a hostname" })
			.refine((val) => val === val.trim(), {
				message: "Domain name cannot have leading or trailing spaces",
			})
			.transform((val) => val.trim())
			.refine((val) => VALID_HOSTNAME_REGEX.test(val), {
				message: INVALID_HOSTNAME_MESSAGE,
			}),
		path: z.string().min(1).optional(),
		internalPath: z.string().optional(),
		stripPath: z.boolean().optional(),
		port: z
			.number()
			.min(1, { message: "Port must be at least 1" })
			.max(65535, { message: "Port must be 65535 or below" })
			.optional(),
		useCustomEntrypoint: z.boolean(),
		customEntrypoint: z.string().optional(),
		https: z.boolean().optional(),
		certificateType: z.enum(["letsencrypt", "none", "custom"]).optional(),
		customCertResolver: z.string().optional(),
		serviceName: z.string().optional(),
		domainType: z.enum(["application", "compose", "preview"]).optional(),
		middlewares: z.array(z.string()).optional(),
	})
	.superRefine((input, ctx) => {
		if (input.https && !input.certificateType) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["certificateType"],
				message: "Required",
			});
		}

		if (input.certificateType === "custom" && !input.customCertResolver) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["customCertResolver"],
				message: "Required",
			});
		}

		if (input.domainType === "compose" && !input.serviceName) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["serviceName"],
				message: "Required",
			});
		}

		// Validate stripPath requires a valid path
		if (input.stripPath && (!input.path || input.path === "/")) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["stripPath"],
				message:
					"Strip path can only be enabled when a path other than '/' is specified",
			});
		}

		// Validate internalPath starts with /
		if (
			input.internalPath &&
			input.internalPath !== "/" &&
			!input.internalPath.startsWith("/")
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["internalPath"],
				message: "Internal path must start with '/'",
			});
		}

		if (input.useCustomEntrypoint && !input.customEntrypoint) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["customEntrypoint"],
				message: "Custom entry point must be specified",
			});
		}
	});

type Domain = z.infer<typeof domain>;

interface Props {
	id: string;
	type: "application" | "compose";
	domainId?: string;
	/** The element that opens the modal. */
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

const EMPTY = (type: Props["type"]): Domain => ({
	host: "",
	path: undefined,
	internalPath: undefined,
	stripPath: false,
	port: undefined,
	useCustomEntrypoint: false,
	customEntrypoint: undefined,
	https: false,
	certificateType: undefined,
	customCertResolver: undefined,
	serviceName: undefined,
	domainType: type,
	middlewares: [],
});

export const AddDomain = ({
	id,
	type,
	domainId = "",
	children,
	open,
	onOpenChange,
}: Props) => {
	const onFollow = useFollow();
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const utils = api.useUtils();
	const { data, refetch } = api.domain.one.useQuery(
		{ domainId },
		{ enabled: isOpen && !!domainId },
	);
	const { data: application } =
		type === "application"
			? api.application.one.useQuery(
					{ applicationId: id },
					{ enabled: isOpen && !!id },
				)
			: api.compose.one.useQuery(
					{ composeId: id },
					{ enabled: isOpen && !!id },
				);
	const { mutateAsync, isError, error, isPending } = domainId
		? api.domain.update.useMutation()
		: api.domain.create.useMutation();
	const { mutateAsync: generateDomain, isPending: isGenerating } =
		api.domain.generateDomain.useMutation();
	const { data: domainRestriction, isPending: restrictionPending } =
		api.domain.restriction.useQuery(undefined, { enabled: isOpen });
	const { data: canGenerateTraefikMeDomains } =
		api.domain.canGenerateTraefikMeDomains.useQuery(
			{ serverId: application?.serverId || "" },
			{ enabled: isOpen },
		);

	const form = useForm<Domain>({
		resolver: zodResolver(domain),
		defaultValues: EMPTY(type),
		mode: "onChange",
	});
	const [certificateType, useCustomEntrypoint, https, domainType, host] =
		useWatch({
			control: form.control,
			name: [
				"certificateType",
				"useCustomEntrypoint",
				"https",
				"domainType",
				"host",
			],
		});
	const isSslip = host?.includes("sslip.io") || false;

	useEffect(() => {
		if (!isOpen) return;
		if (domainId && data)
			form.reset({
				...data,
				path: data.path || undefined,
				internalPath: data.internalPath || undefined,
				stripPath: data.stripPath || false,
				port: data.port || undefined,
				useCustomEntrypoint: !!data.customEntrypoint,
				customEntrypoint: data.customEntrypoint || undefined,
				certificateType: data.certificateType || undefined,
				customCertResolver: data.customCertResolver || undefined,
				serviceName: data.serviceName || undefined,
				domainType: data.domainType || type,
				middlewares: data.middlewares || [],
			});
		else if (!domainId) form.reset(EMPTY(type));
	}, [data, isOpen, domainId]);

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
	}, [isOpen, domainId, domainRestriction]);

	const onSubmit = form.handleSubmit(async (values) => {
		await mutateAsync({
			domainId,
			...(values.domainType === "application" && { applicationId: id }),
			...(values.domainType === "compose" && { composeId: id }),
			...values,
			customEntrypoint: values.useCustomEntrypoint
				? values.customEntrypoint
				: null,
		})
			.then(async (result) => {
				notify("success", {
					header: domainId ? "Domain updated" : "Domain added",
					content:
						values.domainType === "compose"
							? COMPOSE_REDEPLOY_TOAST
							: undefined,
				});
				showCertificateConflictsHint(result.certificateConflicts);
				if (values.domainType === "application") {
					await utils.domain.byApplicationId.invalidate({ applicationId: id });
					await utils.application.readTraefikConfig.invalidate({
						applicationId: id,
					});
				} else if (values.domainType === "compose") {
					await utils.domain.byComposeId.invalidate({ composeId: id });
				}
				if (domainId) refetch();
				setIsOpen(false);
			})
			.catch(() =>
				notify("error", {
					header: domainId
						? "Error updating the domain"
						: "Error adding the domain",
				}),
			);
	});

	const certificateHelp = {
		none: (
			<>
				Serves any certificate from{" "}
				<Link
					href="/dashboard/settings/certificates"
					onFollow={onFollow}
					variant="primary"
					fontSize="body-s"
				>
					Certificates
				</Link>{" "}
				whose name matches this host. Traefik picks it by SNI.
			</>
		),
		letsencrypt: "Gets a certificate for this host automatically.",
		custom:
			"Uses a cert resolver from Traefik's static configuration (traefik.yml). For an uploaded certificate, choose None.",
	};

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setIsOpen(true)}>{children}</Trigger>
			) : (
				open === undefined && (
					<Button onClick={() => setIsOpen(true)}>
						{domainId ? "Edit" : "Add domain"}
					</Button>
				)
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				size="large"
				header={domainId ? "Edit domain" : "Add domain"}
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel={domainId ? "Save" : "Add"}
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
						{type === "compose" && <ComposeRedeployAlert />}
						{domainType === "compose" && (
							<ComposeServiceField
								control={form.control}
								name="serviceName"
								composeId={id}
								enabled={isOpen}
								allowManual
							/>
						)}
						<Controller
							control={form.control}
							name="host"
							render={({ field, fieldState }) => (
								<FormField
									label="Host"
									errorText={fieldState.error?.message}
									description={
										domainRestriction &&
										`Allowed: ${domainRestriction.patterns.join(", ")}${domainRestriction.requireHttps ? " (HTTPS required)" : ""}`
									}
									secondaryControl={
										!restrictionPending &&
										!domainRestriction && (
											<Button
												formAction="none"
												loading={isGenerating}
												onClick={() =>
													generateDomain({
														appName: application?.appName || "",
														serverId: application?.serverId || "",
													})
														.then((generated) => field.onChange(generated))
														.catch((err) =>
															notify("error", {
																header: "Couldn't generate a domain",
																content: err.message,
															}),
														)
												}
											>
												Generate
											</Button>
										)
									}
								>
									<Input
										value={field.value}
										placeholder="app.example.com"
										invalid={!!fieldState.error}
										onChange={({ detail }) => field.onChange(detail.value)}
										onBlur={field.onBlur}
									/>
								</FormField>
							)}
						/>
						{!canGenerateTraefikMeDomains && isSslip && (
							<Alert type="warning">
								Set the server's IP address for sslip.io domains to work:{" "}
								<Link href="/dashboard/settings/server" onFollow={onFollow}>
									{application?.serverId
										? "Remote servers, then Edit server, then Update IP address"
										: "Web server, then Update server IP"}
								</Link>
								.
							</Alert>
						)}
						{isSslip && (
							<Alert type="info">
								sslip.io is a public service without HTTPS, so the HTTPS and
								certificate options have no effect with it.
							</Alert>
						)}
						<ColumnLayout columns={2}>
							<RhfInput
								control={form.control}
								name="path"
								label="Path"
								placeholder="/"
								optional
							/>
							<RhfInput
								control={form.control}
								name="internalPath"
								label="Internal path"
								description="Where the application expects requests. Defaults to /."
								placeholder="/"
								optional
							/>
							<RhfInput
								control={form.control}
								name="port"
								label="Container port"
								description="The port the application listens on inside the container."
								type="number"
								placeholder="3000"
							/>
						</ColumnLayout>
						<RhfToggle
							control={form.control}
							name="stripPath"
							label="Strip path"
							description="Remove the external path before forwarding the request."
						/>
						<RhfToggle
							control={form.control}
							name="useCustomEntrypoint"
							label="Custom entrypoint"
							description="Use a Traefik entrypoint other than web and websecure."
						/>
						{useCustomEntrypoint && (
							<RhfInput
								control={form.control}
								name="customEntrypoint"
								label="Entrypoint name"
								placeholder="web-internal"
							/>
						)}
						<RhfToggle
							control={form.control}
							name="https"
							label="HTTPS"
							description="Serve this domain over TLS."
						/>
						{https && (
							<ColumnLayout columns={2}>
								<RhfSelect
									control={form.control}
									name="certificateType"
									label="Certificate provider"
									description={
										certificateType
											? certificateHelp[certificateType]
											: "Choose how the certificate is provided."
									}
									placeholder="Choose a provider"
									options={[
										{ label: "None", value: "none" },
										{ label: "Let's Encrypt", value: "letsencrypt" },
										{ label: "Custom resolver", value: "custom" },
									]}
								/>
								{certificateType === "custom" && (
									<RhfInput
										control={form.control}
										name="customCertResolver"
										label="Resolver name"
										description="As named in Traefik's static configuration."
										placeholder="myresolver"
									/>
								)}
							</ColumnLayout>
						)}
						<Controller
							control={form.control}
							name="middlewares"
							render={({ field }) => (
								<TokenListField
									value={field.value}
									onChange={(next) => field.onChange(Array.from(new Set(next)))}
									label={
										<span>
											Middlewares <i>- optional</i>
										</span>
									}
									description="Traefik middleware references. They must exist in your Traefik configuration."
									placeholder="rate-limit@file"
									emptyText="No middlewares."
								/>
							)}
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
