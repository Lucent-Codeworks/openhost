import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { GiteaIcon } from "~/components/icons/data-tools-icons";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";
import {
	type GiteaProviderResponse,
	getGiteaOAuthUrl,
} from "~/utils/gitea-utils";
import { useUrl } from "~/utils/hooks/use-url";

const Schema = z.object({
	name: z.string().min(1, {
		message: "Name is required",
	}),
	giteaUrl: z.string().min(1, {
		message: "Gitea URL is required",
	}),
	giteaInternalUrl: z
		.union([z.string().url(), z.literal("")])
		.optional()
		.transform((v) => (v === "" ? undefined : v)),
	clientId: z.string().min(1, {
		message: "Client ID is required",
	}),
	clientSecret: z.string().min(1, {
		message: "Client Secret is required",
	}),
	redirectUri: z.string().min(1, {
		message: "Redirect URI is required",
	}),
	organizationName: z.string().optional(),
});

type Schema = z.infer<typeof Schema>;

interface Props {
	/** Controlled mode; the built-in trigger button is hidden. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const AddGiteaProvider = ({ open, onOpenChange }: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};

	const baseUrl = useUrl();

	const { mutateAsync, error, isError, reset } = api.gitea.create.useMutation();
	const webhookUrl = `${baseUrl}/api/providers/gitea/callback`;

	const form = useForm({
		defaultValues: {
			clientId: "",
			clientSecret: "",
			redirectUri: webhookUrl,
			name: "",
			giteaUrl: "https://gitea.com",
			giteaInternalUrl: "",
		},
		resolver: zodResolver(Schema),
	});

	const giteaUrl = form.watch("giteaUrl");

	useEffect(() => {
		if (!isOpen) return;
		form.reset({
			clientId: "",
			clientSecret: "",
			redirectUri: webhookUrl,
			name: "",
			giteaUrl: "https://gitea.com",
			giteaInternalUrl: "",
		});
		reset();
	}, [form, webhookUrl, isOpen, reset]);

	const onSubmit = form.handleSubmit(async (data: Schema) => {
		try {
			const result = (await mutateAsync({
				clientId: data.clientId,
				clientSecret: data.clientSecret,
				name: data.name,
				redirectUri: data.redirectUri,
				giteaUrl: data.giteaUrl,
				giteaInternalUrl: data.giteaInternalUrl || undefined,
				organizationName: data.organizationName,
			})) as unknown as GiteaProviderResponse;

			if (!result || !result.giteaId) {
				notify("error", {
					header: "Couldn't read the Gitea provider ID from the response",
				});
				return;
			}

			window.open(getGiteaOAuthUrl(result.giteaId), "_blank");

			notify("success", { header: "Added the Gitea provider" });
			setIsOpen(false);
		} catch {
			// The mutation error is shown in the modal.
		}
	});

	return (
		<>
			{open === undefined && (
				<Trigger onOpen={() => setIsOpen(true)}>
					<Button iconSvg={<GiteaIcon />}>Gitea</Button>
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				header="Connect Gitea"
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel="Configure Gitea app"
						onPrimary={() => void onSubmit()}
						loading={form.formState.isSubmitting}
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
							<Alert type="error" header="Couldn't configure Gitea">
								{error?.message}
							</Alert>
						)}
						<Box variant="div" color="text-body-secondary">
							To connect your Gitea account, create an OAuth2 application in
							your Gitea settings:
							<ol>
								<li>
									Open your{" "}
									<Link
										href={`${giteaUrl}/user/settings/applications`}
										external
									>
										Gitea settings
									</Link>
								</li>
								<li>Go to Applications, then Create new OAuth2 application</li>
								<li>
									Create an application with these details:
									<ul>
										<li>Name: Dokploy</li>
										<li>
											Redirect URI:{" "}
											<CopyToClipboard
												variant="inline"
												textToCopy={webhookUrl}
												copySuccessText="Redirect URI copied"
												copyErrorText="Couldn't copy the redirect URI"
											/>
										</li>
									</ul>
								</li>
								<li>
									Copy the client ID and secret you receive and paste them
									below.
								</li>
							</ol>
						</Box>
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="my-personal-account"
						/>
						<RhfInput
							control={form.control}
							name="giteaUrl"
							label="Gitea URL"
							placeholder="https://gitea.com/"
						/>
						<RhfInput
							control={form.control}
							name="giteaInternalUrl"
							label="Internal URL"
							optional
							placeholder="http://gitea:3000"
							description="Use when Gitea runs on the same instance as Dokploy. The OAuth token exchange then reaches Gitea over the internal network (for example a Docker service name)."
						/>
						<RhfInput
							control={form.control}
							name="redirectUri"
							label="Redirect URI"
							disabled
						/>
						<RhfInput
							control={form.control}
							name="clientId"
							label="Client ID"
							placeholder="Client ID"
						/>
						<RhfInput
							control={form.control}
							name="clientSecret"
							label="Client secret"
							type="password"
							placeholder="Client secret"
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
