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
import { GitlabIcon } from "~/components/icons/data-tools-icons";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";
import { useUrl } from "~/utils/hooks/use-url";

const Schema = z.object({
	name: z.string().min(1, {
		message: "Name is required",
	}),
	gitlabUrl: z.string().min(1, {
		message: "GitLab URL is required",
	}),
	gitlabInternalUrl: z
		.union([z.string().url(), z.literal("")])
		.optional()
		.transform((v) => (v === "" ? undefined : v)),
	applicationId: z.string().min(1, {
		message: "Application ID is required",
	}),
	applicationSecret: z.string().min(1, {
		message: "Application Secret is required",
	}),

	redirectUri: z.string().min(1, {
		message: "Redirect URI is required",
	}),
	groupName: z.string().optional(),
});

type Schema = z.infer<typeof Schema>;

interface Props {
	/** Controlled mode; the built-in trigger button is hidden. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const AddGitlabProvider = ({ open, onOpenChange }: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const utils = api.useUtils();
	const url = useUrl();
	const { data: auth } = api.user.get.useQuery();
	const { mutateAsync, error, isError, reset } =
		api.gitlab.create.useMutation();
	const webhookUrl = `${url}/api/providers/gitlab/callback`;

	const form = useForm({
		defaultValues: {
			applicationId: "",
			applicationSecret: "",
			groupName: "",
			redirectUri: webhookUrl,
			name: "",
			gitlabUrl: "https://gitlab.com",
			gitlabInternalUrl: "",
		},
		resolver: zodResolver(Schema),
	});

	const gitlabUrl = form.watch("gitlabUrl");

	useEffect(() => {
		if (!isOpen) return;
		form.reset({
			applicationId: "",
			applicationSecret: "",
			groupName: "",
			redirectUri: webhookUrl,
			name: "",
			gitlabUrl: "https://gitlab.com",
			gitlabInternalUrl: "",
		});
		reset();
	}, [form, isOpen, webhookUrl, reset]);

	const onSubmit = form.handleSubmit(async (data: Schema) => {
		await mutateAsync({
			applicationId: data.applicationId || "",
			secret: data.applicationSecret || "",
			groupName: data.groupName || "",
			authId: auth?.id || "",
			name: data.name || "",
			redirectUri: data.redirectUri || "",
			gitlabUrl: data.gitlabUrl || "https://gitlab.com",
			gitlabInternalUrl: data.gitlabInternalUrl || undefined,
		})
			.then(async () => {
				await utils.gitProvider.getAll.invalidate();
				notify("success", { header: "Added the GitLab provider" });
				setIsOpen(false);
			})
			.catch(() => {});
	});

	return (
		<>
			{open === undefined && (
				<Trigger onOpen={() => setIsOpen(true)}>
					<Button iconSvg={<GitlabIcon />}>GitLab</Button>
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				header="Connect GitLab"
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel="Configure GitLab app"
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
							<Alert type="error" header="Couldn't configure GitLab">
								{error?.message}
							</Alert>
						)}
						<Box variant="div" color="text-body-secondary">
							To connect your GitLab account, create an application in your
							GitLab settings:
							<ol>
								<li>
									Open your{" "}
									<Link href={`${gitlabUrl}/-/profile/applications`} external>
										GitLab profile settings
									</Link>
								</li>
								<li>Go to Applications</li>
								<li>
									Create an application with these details:
									<ul>
										<li>Name: openhost</li>
										<li>
											Redirect URI:{" "}
											<CopyToClipboard
												variant="inline"
												textToCopy={webhookUrl}
												copySuccessText="Redirect URI copied"
												copyErrorText="Couldn't copy the redirect URI"
											/>
										</li>
										<li>Scopes: api, read_user, read_repository</li>
									</ul>
								</li>
								<li>
									Copy the application ID and secret you receive and paste them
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
							name="gitlabUrl"
							label="GitLab URL"
							placeholder="https://gitlab.com/"
						/>
						<RhfInput
							control={form.control}
							name="gitlabInternalUrl"
							label="Internal URL"
							optional
							placeholder="http://gitlab:80"
							description="Use when GitLab runs on the same instance as openhost. The OAuth token exchange then reaches GitLab over the internal network (for example a Docker service name)."
						/>
						<RhfInput
							control={form.control}
							name="redirectUri"
							label="Redirect URI"
							disabled
						/>
						<RhfInput
							control={form.control}
							name="applicationId"
							label="Application ID"
							placeholder="Application ID"
						/>
						<RhfInput
							control={form.control}
							name="applicationSecret"
							label="Application secret"
							type="password"
							placeholder="Application secret"
						/>
						<RhfInput
							control={form.control}
							name="groupName"
							label="Group names"
							optional
							constraintText="Comma-separated. For organization or group access, use the group's slug, for example my-org."
							placeholder="my-org"
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
