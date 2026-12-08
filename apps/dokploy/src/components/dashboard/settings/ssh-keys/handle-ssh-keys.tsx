import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import {
	sshKeyCreate,
	type sshKeyType,
	sshKeyUpdate,
} from "@/server/db/validations";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfTextarea } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

type SSHKey = z.infer<typeof sshKeyCreate>;

interface Props {
	sshKeyId?: string;
	children?: ReactNode;
	/** Controlled mode; without children no trigger is rendered. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleSSHKeys = ({
	sshKeyId,
	children,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();

	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};

	const { data } = api.sshKey.one.useQuery(
		{
			sshKeyId: sshKeyId || "",
		},
		{
			enabled: !!sshKeyId,
		},
	);

	const { mutateAsync, isError, error, isPending } = sshKeyId
		? api.sshKey.update.useMutation()
		: api.sshKey.create.useMutation();

	const generateMutation = api.sshKey.generate.useMutation();

	const form = useForm<SSHKey>({
		resolver: zodResolver(
			(sshKeyId ? sshKeyUpdate : sshKeyCreate) as typeof sshKeyCreate,
		),
		defaultValues: {
			name: "",
			description: "",
			publicKey: "",
			privateKey: "",
		},
	});

	useEffect(() => {
		if (data) {
			form.reset({
				...data,
				description: data.description || undefined,
			});
		} else {
			form.reset();
		}
	}, [data, form, form.reset]);

	const onSubmit = async (data: SSHKey) => {
		await mutateAsync({
			...data,
			organizationId: "",
			sshKeyId: sshKeyId || "",
		})
			.then(async () => {
				notify("success", {
					header: sshKeyId ? "Updated the SSH key" : "Created the SSH key",
				});
				await utils.sshKey.all.invalidate();
				form.reset();
				setIsOpen(false);
			})
			.catch(() => {
				notify("error", {
					header: sshKeyId
						? "Couldn't update the SSH key"
						: "Couldn't create the SSH key",
				});
			});
	};

	const submit = () => void form.handleSubmit(onSubmit)();

	const onGenerateSSHKey = (type: z.infer<typeof sshKeyType>) =>
		generateMutation
			.mutateAsync(type)
			.then(async (data) => {
				notify("success", { header: "Generated an SSH key pair" });
				form.setValue("privateKey", data.privateKey);
				form.setValue("publicKey", data.publicKey);
			})
			.catch(() => {
				notify("error", { header: "Couldn't generate the SSH key" });
			});

	const downloadKey = (content: string, keyType: "private" | "public") => {
		const keyName = form.watch("name");
		const publicKey = form.watch("publicKey");

		const isEd25519 = publicKey.startsWith("ssh-ed25519");
		const defaultName = isEd25519 ? "id_ed25519" : "id_rsa";

		const filename = keyName
			? `${keyName}${sshKeyId ? `_${sshKeyId}` : ""}_${keyType}_${defaultName}${keyType === "public" ? ".pub" : ""}`
			: `${defaultName}${keyType === "public" ? ".pub" : ""}`;
		const blob = new Blob([content], { type: "text/plain" });
		const url = window.URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = filename;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		window.URL.revokeObjectURL(url);
	};

	const privateKey = form.watch("privateKey");
	const publicKey = form.watch("publicKey");
	const showTrigger = open === undefined || children !== undefined;

	return (
		<>
			{showTrigger && (
				<Trigger onOpen={() => setIsOpen(true)}>
					{children ??
						(sshKeyId ? (
							<Button
								variant="icon"
								iconName="edit"
								ariaLabel="Edit SSH key"
							/>
						) : (
							<Button variant="primary">Add SSH key</Button>
						))}
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				size="large"
				header={sshKeyId ? "Edit SSH key" : "Add SSH key"}
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel={sshKeyId ? "Save changes" : "Add SSH key"}
						onPrimary={submit}
						loading={isPending}
						extra={
							<>
								{privateKey && (
									<Button
										iconName="download"
										onClick={() => downloadKey(privateKey, "private")}
									>
										Private key
									</Button>
								)}
								{publicKey && (
									<Button
										iconName="download"
										onClick={() => downloadKey(publicKey, "public")}
									>
										Public key
									</Button>
								)}
							</>
						}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						submit();
					}}
				>
					<SpaceBetween size="l">
						<Box variant="p" color="text-body-secondary">
							Paste one of your existing keys or generate a new pair.
						</Box>
						{!sshKeyId && (
							<SpaceBetween direction="horizontal" size="xs">
								<Button
									formAction="none"
									loading={generateMutation.isPending}
									onClick={() => void onGenerateSSHKey({ type: "rsa" })}
								>
									Generate RSA key
								</Button>
								<Button
									formAction="none"
									loading={generateMutation.isPending}
									onClick={() => void onGenerateSSHKey({ type: "ed25519" })}
								>
									Generate ED25519 key
								</Button>
							</SpaceBetween>
						)}
						{isError && <Alert type="error">{error?.message}</Alert>}
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="Personal projects"
						/>
						<RhfInput
							control={form.control}
							name="description"
							label="Description"
							optional
							placeholder="Used on my personal Hetzner VPS"
						/>
						<RhfTextarea
							control={form.control}
							name="privateKey"
							label="Private key"
							rows={5}
							placeholder="-----BEGIN RSA PRIVATE KEY-----"
						/>
						<RhfInput
							control={form.control}
							name="publicKey"
							label="Public key"
							placeholder="ssh-rsa AAAAB3NzaC1yc2E"
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
