import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Toggle from "@cloudscape-design/components/toggle";
import { format } from "date-fns";
import { useEffect, useRef, useState } from "react";
import { GithubIcon } from "~/components/icons/data-tools-icons";
import { ModalFooter } from "~/components/kit/modal-footer";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";
import { DEFAULT_GITHUB_URL, resolveGithubBaseUrl } from "~/utils/github-utils";

interface Props {
	/** Controlled mode; the built-in trigger button is hidden. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const AddGithubProvider = ({ open, onOpenChange }: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const formRef = useRef<HTMLFormElement>(null);
	const { data: activeOrganization } = api.organization.active.useQuery();

	const { data: session } = api.user.session.useQuery();
	const [manifest, setManifest] = useState("");
	const [isOrganization, setIsOrganization] = useState(false);
	const [organizationName, setOrganization] = useState("");
	const [githubUrl, setGithubUrl] = useState(DEFAULT_GITHUB_URL);

	const { baseUrl, error: githubUrlError } = resolveGithubBaseUrl(githubUrl);

	const randomString = () => Math.random().toString(36).slice(2, 8);

	useEffect(() => {
		const url = document.location.origin;
		const manifest = JSON.stringify(
			{
				redirect_url: `${origin}/api/providers/github/setup?organizationId=${activeOrganization?.id ?? ""}&userId=${session?.user?.id ?? ""}&githubUrl=${encodeURIComponent(baseUrl)}`,
				name: `openhost-${format(new Date(), "yyyy-MM-dd")}-${randomString()}`,
				url: origin,
				hook_attributes: {
					url: `${url}/api/deploy/github`,
				},
				callback_urls: [`${origin}/api/providers/github/setup`],
				public: false,
				request_oauth_on_install: true,
				default_permissions: {
					contents: "read",
					metadata: "read",
					emails: "read",
					pull_requests: "write",
				},
				default_events: ["pull_request", "push"],
			},
			null,
			4,
		);

		setManifest(manifest);
	}, [activeOrganization?.id, session?.user?.id, baseUrl]);

	const disabled =
		!!githubUrlError || (isOrganization && organizationName.length < 1);
	const installationsUrl =
		isOrganization && organizationName
			? `${baseUrl}/organizations/${organizationName}/settings/installations`
			: `${baseUrl}/settings/installations`;

	return (
		<>
			{open === undefined && (
				<Trigger onOpen={() => setVisible(true)}>
					<Button iconSvg={<GithubIcon />}>GitHub</Button>
				</Trigger>
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				header="Connect GitHub"
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel="Create GitHub app"
						onPrimary={() => formRef.current?.submit()}
						disabled={disabled}
					/>
				}
			>
				{/* GitHub's app manifest flow needs a real POST navigation to GitHub. */}
				<form
					ref={formRef}
					action={
						isOrganization
							? `${baseUrl}/organizations/${organizationName}/settings/apps/new?state=gh_init:${activeOrganization?.id}:${session?.user?.id ?? ""}`
							: `${baseUrl}/settings/apps/new?state=gh_init:${activeOrganization?.id}:${session?.user?.id ?? ""}`
					}
					method="post"
					onSubmit={(event) => {
						if (disabled) event.preventDefault();
					}}
				>
					<input type="hidden" name="manifest" value={manifest} />
					<SpaceBetween size="l">
						<Box variant="p" color="text-body-secondary">
							To connect your GitHub account, create and install a GitHub app.
							It only takes a few minutes.
						</Box>
						<FormField
							label="GitHub URL"
							constraintText="Leave as is for github.com. For GitHub Enterprise, use your instance URL (for example https://acme.ghe.com or https://github.acme.com)."
							errorText={githubUrlError}
						>
							<Input
								placeholder={DEFAULT_GITHUB_URL}
								value={githubUrl}
								onChange={({ detail }) => setGithubUrl(detail.value)}
								invalid={!!githubUrlError}
							/>
						</FormField>
						<Toggle
							checked={isOrganization}
							onChange={({ detail }) => setIsOrganization(detail.checked)}
						>
							Create the app in an organization
						</Toggle>
						{isOrganization && (
							<FormField label="Organization name">
								<Input
									placeholder="Organization name"
									value={organizationName}
									onChange={({ detail }) => setOrganization(detail.value)}
								/>
							</FormField>
						)}
						{isOrganization && !organizationName ? (
							<Box color="text-status-inactive">
								Unsure if you already have an app?
							</Box>
						) : (
							<Link href={installationsUrl} external>
								Unsure if you already have an app?
							</Link>
						)}
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
