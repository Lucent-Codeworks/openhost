import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const Schema = z.object({
	name: z.string().min(1, {
		message: "Name is required",
	}),
	username: z.string().min(1, {
		message: "Username is required",
	}),
	email: z.string().email().optional(),
	workspaceName: z.string().optional(),
	apiToken: z.string().optional(),
	appPassword: z.string().optional(),
});

type Schema = z.infer<typeof Schema>;

interface Props {
	bitbucketId: string;
	/** Controlled mode; the built-in trigger button is hidden. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

type TestResult = { type: "success" | "error"; message: string } | null;

export const EditBitbucketProvider = ({
	bitbucketId,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const { data: bitbucket } = api.bitbucket.one.useQuery(
		{
			bitbucketId,
		},
		{
			enabled: !!bitbucketId,
		},
	);

	const utils = api.useUtils();
	const { mutateAsync, error, isError, reset } =
		api.bitbucket.update.useMutation();
	const { mutateAsync: testConnection, isPending } =
		api.bitbucket.testConnection.useMutation();
	const [testResult, setTestResult] = useState<TestResult>(null);
	const form = useForm<Schema>({
		defaultValues: {
			username: "",
			email: "",
			workspaceName: "",
			apiToken: "",
			appPassword: "",
		},
		resolver: zodResolver(Schema),
	});

	const username = form.watch("username");
	const email = form.watch("email");
	const workspaceName = form.watch("workspaceName");
	const apiToken = form.watch("apiToken");
	const appPassword = form.watch("appPassword");

	useEffect(() => {
		if (!isOpen) return;
		form.reset({
			username: bitbucket?.bitbucketUsername || "",
			email: bitbucket?.bitbucketEmail || "",
			workspaceName: bitbucket?.bitbucketWorkspaceName || "",
			name: bitbucket?.gitProvider.name || "",
			apiToken: bitbucket?.apiToken || "",
			appPassword: bitbucket?.appPassword || "",
		});
		setTestResult(null);
		reset();
	}, [form, isOpen, bitbucket, reset]);

	const onSubmit = form.handleSubmit(async (data) => {
		await mutateAsync({
			bitbucketId,
			gitProviderId: bitbucket?.gitProviderId || "",
			bitbucketUsername: data.username,
			bitbucketEmail: data.email || "",
			bitbucketWorkspaceName: data.workspaceName || "",
			name: data.name || "",
			apiToken: data.apiToken || "",
			appPassword: data.appPassword || "",
		})
			.then(async () => {
				await utils.gitProvider.getAll.invalidate();
				notify("success", { header: "Updated the Bitbucket provider" });
				setIsOpen(false);
			})
			.catch(() => {});
	});

	return (
		<>
			{open === undefined && (
				<Trigger onOpen={() => setIsOpen(true)}>
					<Button variant="icon" iconName="edit" ariaLabel="Edit provider" />
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				header="Edit Bitbucket provider"
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel="Save changes"
						onPrimary={() => void onSubmit()}
						loading={form.formState.isSubmitting}
						extra={
							<Button
								loading={isPending}
								onClick={async () => {
									setTestResult(null);
									await testConnection({
										bitbucketId,
										bitbucketUsername: username,
										bitbucketEmail: email,
										workspaceName: workspaceName,
										apiToken: apiToken,
										appPassword: appPassword,
									})
										.then((message) =>
											setTestResult({ type: "success", message }),
										)
										.catch((error) =>
											setTestResult({ type: "error", message: error.message }),
										);
								}}
							>
								Test connection
							</Button>
						}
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
							<Alert type="error" header="Couldn't update the provider">
								{error?.message}
							</Alert>
						)}
						{testResult && (
							<Alert
								type={testResult.type}
								header={
									testResult.type === "success"
										? "Connection works"
										: "Connection failed"
								}
								dismissible
								onDismiss={() => setTestResult(null)}
							>
								{testResult.message}
							</Alert>
						)}
						<Box variant="p" color="text-body-secondary">
							Use an API token (recommended), or an app password for legacy
							support.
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
							label="Email"
							type="email"
							constraintText="Required for API tokens."
							placeholder="Your Bitbucket email address"
						/>
						<RhfInput
							control={form.control}
							name="workspaceName"
							label="Workspace name"
							optional
							constraintText="For organization accounts."
						/>
						<Header
							variant="h3"
							description="Switch to an API token to keep this provider working."
						>
							Authentication
						</Header>
						<RhfInput
							control={form.control}
							name="apiToken"
							label="API token"
							type="password"
							constraintText="Recommended."
							placeholder="Enter your Bitbucket API token"
						/>
						<RhfInput
							control={form.control}
							name="appPassword"
							label="App password"
							type="password"
							constraintText="Legacy. Stops working in June 2026."
							placeholder="Enter your Bitbucket app password"
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
