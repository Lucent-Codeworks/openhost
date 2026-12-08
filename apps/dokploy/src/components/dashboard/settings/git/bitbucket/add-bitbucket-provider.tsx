import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { BitbucketIcon } from "~/components/icons/data-tools-icons";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const Schema = z.object({
	name: z.string().min(1, { message: "Name is required" }),
	username: z.string().min(1, { message: "Username is required" }),
	email: z.string().email().optional(),
	apiToken: z.string().min(1, { message: "API Token is required" }),
	workspaceName: z.string().optional(),
});

type Schema = z.infer<typeof Schema>;

interface Props {
	/** Controlled mode; the built-in trigger button is hidden. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const AddBitbucketProvider = ({ open, onOpenChange }: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const utils = api.useUtils();
	const { mutateAsync, error, isError, reset } =
		api.bitbucket.create.useMutation();
	const { data: auth } = api.user.get.useQuery();
	const form = useForm<Schema>({
		defaultValues: {
			username: "",
			apiToken: "",
			workspaceName: "",
		},
		resolver: zodResolver(Schema),
	});

	useEffect(() => {
		if (!isOpen) return;
		form.reset({
			username: "",
			email: "",
			apiToken: "",
			workspaceName: "",
		});
		reset();
	}, [form, isOpen, reset]);

	const onSubmit = form.handleSubmit(async (data) => {
		await mutateAsync({
			bitbucketUsername: data.username,
			apiToken: data.apiToken,
			bitbucketWorkspaceName: data.workspaceName || "",
			authId: auth?.id || "",
			name: data.name || "",
			bitbucketEmail: data.email || "",
		})
			.then(async () => {
				await utils.gitProvider.getAll.invalidate();
				notify("success", { header: "Added the Bitbucket provider" });
				setIsOpen(false);
			})
			.catch(() => {});
	});

	return (
		<>
			{open === undefined && (
				<Trigger onOpen={() => setIsOpen(true)}>
					<Button iconSvg={<BitbucketIcon />}>Bitbucket</Button>
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				header="Connect Bitbucket"
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel="Configure Bitbucket"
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
							<Alert type="error" header="Couldn't configure Bitbucket">
								{error?.message}
							</Alert>
						)}
						<Alert type="warning">
							Bitbucket app passwords are deprecated for new providers. Use an
							API token instead. Existing providers with app passwords keep
							working until June 9, 2026.
						</Alert>
						<Box variant="div" color="text-body-secondary">
							Create a token in your{" "}
							<Link
								href="https://id.atlassian.com/manage-profile/security/api-tokens"
								external
							>
								Atlassian account settings
							</Link>
							:
							<ul>
								<li>Choose Create API token with scopes</li>
								<li>Pick an expiration date (at most one year)</li>
								<li>Select the Bitbucket product</li>
								<li>
									Select these scopes: read:repository:bitbucket,
									read:pullrequest:bitbucket, read:webhook:bitbucket,
									read:workspace:bitbucket, write:webhook:bitbucket
								</li>
							</ul>
						</Box>
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="my-personal-account"
						/>
						<RhfInput
							control={form.control}
							name="username"
							label="Bitbucket username"
							placeholder="Your Bitbucket username"
						/>
						<RhfInput
							control={form.control}
							name="email"
							label="Bitbucket email"
							placeholder="Your Bitbucket email"
						/>
						<RhfInput
							control={form.control}
							name="apiToken"
							label="API token"
							placeholder="Paste your Bitbucket API token"
						/>
						<RhfInput
							control={form.control}
							name="workspaceName"
							label="Workspace name"
							optional
							constraintText="For organization accounts."
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
