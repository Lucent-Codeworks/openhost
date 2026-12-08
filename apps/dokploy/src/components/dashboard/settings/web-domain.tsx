import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import {
	INVALID_HOSTNAME_MESSAGE,
	VALID_HOSTNAME_REGEX,
} from "@dokploy/server/utils/hostname-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { showCertificateConflictsHint } from "~/components/dashboard/settings/servers/actions/fix-certificate-conflicts";
import { RhfInput, RhfSelect, RhfToggle } from "~/components/kit/rhf";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";

const certificateOptions = [
	{ value: "none", label: "None" },
	{ value: "letsencrypt", label: "Let's Encrypt" },
];

const addServerDomain = z
	.object({
		domain: z
			.string()
			.trim()
			.toLowerCase()
			// empty clears the server domain and reverts to IP-only access
			.refine((val) => val === "" || VALID_HOSTNAME_REGEX.test(val), {
				message: INVALID_HOSTNAME_MESSAGE,
			}),
		letsEncryptEmail: z.string().trim(),
		https: z.boolean().optional(),
		certificateType: z.enum(["letsencrypt", "none", "custom"]),
	})
	.superRefine((data, ctx) => {
		if (data.domain && data.https && !data.certificateType) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["certificateType"],
				message: "Required",
			});
		}
		if (
			data.domain &&
			data.https &&
			data.certificateType === "letsencrypt" &&
			!data.letsEncryptEmail
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message:
					"LetsEncrypt email is required when certificate type is letsencrypt",
				path: ["letsEncryptEmail"],
			});
		}
	});

type AddServerDomain = z.infer<typeof addServerDomain>;

export const WebDomain = () => {
	const { data, refetch } = api.settings.getWebServerSettings.useQuery();
	const { mutateAsync, isPending } =
		api.settings.assignDomainServer.useMutation();

	const form = useForm<AddServerDomain>({
		defaultValues: {
			domain: "",
			certificateType: "none",
			letsEncryptEmail: "",
			https: false,
		},
		resolver: zodResolver(addServerDomain),
	});
	const https = form.watch("https");
	const domain = form.watch("domain") || "";
	const host = data?.host || "";
	const hasChanged = domain !== host;
	useEffect(() => {
		if (data) {
			form.reset({
				domain: data?.host || "",
				certificateType: data?.certificateType || "none",
				letsEncryptEmail: data?.letsEncryptEmail || "",
				https: data?.https || false,
			});
		}
	}, [form, form.reset, data]);

	const onSubmit = async (data: AddServerDomain) => {
		await mutateAsync({
			host: data.domain,
			letsEncryptEmail: data.letsEncryptEmail,
			certificateType: data.certificateType,
			https: data.https,
		})
			.then(async (result) => {
				await refetch();
				notify("success", { header: "Domain saved" });
				if (typeof result === "object") {
					showCertificateConflictsHint(result.certificateConflicts);
				}
			})
			.catch(() => {
				notify("error", { header: "Couldn't save the domain" });
			});
	};

	const c = form.control;

	return (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				form.handleSubmit(onSubmit)();
			}}
		>
			<Form
				actions={
					<Button variant="primary" formAction="submit" loading={isPending}>
						Save
					</Button>
				}
			>
				<Container
					header={
						<Header
							variant="h2"
							description="The domain the openhost panel is served on."
						>
							Server domain
						</Header>
					}
				>
					<SpaceBetween size="l">
						{hasChanged && (
							<AlertBlock type="warning" header="Changing the panel URL">
								Update your GitHub Apps after changing the server URL so
								auto-deploy and preview deployments keep working.
							</AlertBlock>
						)}
						<ColumnLayout columns={2}>
							<RhfInput
								control={c}
								name="domain"
								label="Domain"
								placeholder="openhost.example.com"
								description="Leave empty to use the server IP only."
							/>
							<RhfInput
								control={c}
								name="letsEncryptEmail"
								label="Let's Encrypt email"
								placeholder="you@example.com"
							/>
						</ColumnLayout>
						<RhfToggle
							control={c}
							name="https"
							label="HTTPS"
							description="Automatically provision an SSL certificate."
						/>
						{https && (
							<RhfSelect
								control={c}
								name="certificateType"
								label="Certificate provider"
								options={certificateOptions}
							/>
						)}
					</SpaceBetween>
				</Container>
			</Form>
		</form>
	);
};
