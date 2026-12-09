import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { showCertificateConflictsHint } from "~/components/dashboard/settings/servers/actions/fix-certificate-conflicts";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfCustom, RhfInput, RhfTextarea } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";

const certificateDataHolder =
	"-----BEGIN CERTIFICATE-----\nMIIFRDCCAyygAwIBAgIUEPOR47ys6VDwMVB9tYoeEka83uQwDQYJKoZIhvcNAQELBQAwGTEXMBUGA1UEAwwObWktZG9taW5pby5jb20wHhcNMjQwMzExMDQyNzU3WhcN\n------END CERTIFICATE-----";

const privateKeyDataHolder =
	"-----BEGIN PRIVATE KEY-----\nMIIFRDCCAyygAwIBAgIUEPOR47ys6VDwMVB9tYoeEka83uQwDQYJKoZIhvcNAQELBQAwGTEXMBUGA1UEAwwObWktZG9taW5pby5jb20wHhcNMjQwMzExMDQyNzU3WhcN\n-----END PRIVATE KEY-----";

const handleCertificateSchema = z.object({
	name: z.string().min(1, "Name is required"),
	certificateData: z.string().min(1, "Certificate data is required"),
	privateKey: z.string().min(1, "Private key is required"),
	serverId: z.string().optional(),
});

type HandleCertificateForm = z.infer<typeof handleCertificateSchema>;

interface Props {
	certificateId?: string;
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleCertificate = ({
	certificateId,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const utils = api.useUtils();

	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: servers } = api.server.withSSHKey.useQuery();
	const hasServers = servers && servers.length > 0;
	const shouldShowServerDropdown = hasServers && !certificateId; // Hide on edit

	const { data: existingCert, refetch } = api.certificates.one.useQuery(
		{ certificateId: certificateId || "" },
		{ enabled: !!certificateId },
	);

	const createMutation = api.certificates.create.useMutation();
	const updateMutation = api.certificates.update.useMutation();
	const mutation = certificateId ? updateMutation : createMutation;
	const { mutateAsync, isError, error, isPending } = mutation;

	const form = useForm<HandleCertificateForm>({
		defaultValues: {
			name: "",
			certificateData: "",
			privateKey: "",
		},
		resolver: zodResolver(handleCertificateSchema),
	});

	useEffect(() => {
		if (existingCert) {
			form.reset({
				name: existingCert.name,
				certificateData: existingCert.certificateData,
				privateKey: existingCert.privateKey,
			});
		} else {
			form.reset({
				name: "",
				certificateData: "",
				privateKey: "",
			});
		}
	}, [existingCert, form, isOpen]);

	const onSubmit = async (data: HandleCertificateForm) => {
		const basePayload = {
			name: data.name,
			certificateData: data.certificateData,
			privateKey: data.privateKey,
		};

		const promise = certificateId
			? updateMutation.mutateAsync({
					certificateId,
					...basePayload,
				})
			: createMutation.mutateAsync({
					...basePayload,
					serverId: data.serverId === "dokploy" ? undefined : data.serverId,
					organizationId: "",
				});

		await promise
			.then(async (result) => {
				notify("success", {
					header: certificateId ? "Certificate updated" : "Certificate added",
				});
				showCertificateConflictsHint(result.certificateConflicts);
				await utils.certificates.all.invalidate();
				if (certificateId) {
					refetch();
				}
				setOpen(false);
			})
			.catch(() => {
				notify("error", {
					header: certificateId
						? "Couldn't update the certificate"
						: "Couldn't add the certificate",
				});
			});
	};

	const serverOptions = [
		...(!isCloud
			? [{ value: "dokploy", label: "openhost", description: "Default" }]
			: []),
		...(servers ?? []).map((s) => ({
			value: s.serverId,
			label: s.name,
			description: s.ipAddress,
		})),
	];

	const c = form.control;

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setOpen(true)}>{children}</Trigger>
			) : (
				!certificateId &&
				open === undefined && (
					<Button variant="primary" onClick={() => setOpen(true)}>
						Add certificate
					</Button>
				)
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setOpen(false)}
				size="large"
				header={certificateId ? "Edit certificate" : "Add certificate"}
				footer={
					<ModalFooter
						onCancel={() => setOpen(false)}
						primaryLabel={certificateId ? "Save" : "Add"}
						onPrimary={form.handleSubmit(onSubmit)}
						loading={isPending}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						form.handleSubmit(onSubmit)();
					}}
				>
					<SpaceBetween size="l">
						{isError && <AlertBlock type="error">{error?.message}</AlertBlock>}
						<RhfInput
							control={c}
							name="name"
							label="Name"
							placeholder="My certificate"
						/>
						<RhfTextarea
							control={c}
							name="certificateData"
							label="Certificate"
							description="PEM-encoded certificate, including any intermediates."
							placeholder={certificateDataHolder}
							rows={6}
						/>
						<RhfTextarea
							control={c}
							name="privateKey"
							label="Private key"
							placeholder={privateKeyDataHolder}
							rows={6}
						/>
						{shouldShowServerDropdown && (
							<RhfCustom
								control={c}
								name="serverId"
								label="Server"
								optional={!isCloud}
								description="Where Traefik should serve this certificate."
								render={({ value, onChange }) => (
									<Select
										placeholder="Choose a server"
										selectedOption={
											serverOptions.find(
												(o) =>
													o.value === (value || (!isCloud ? "dokploy" : "")),
											) ?? null
										}
										onChange={({ detail }) =>
											onChange(detail.selectedOption.value)
										}
										options={serverOptions}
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
