import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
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
	gitlabUrl: z.string().url({
		message: "Invalid Gitlab URL",
	}),
	gitlabInternalUrl: z
		.union([z.string().url(), z.literal("")])
		.optional()
		.transform((v) => (v === "" ? undefined : v)),
	groupName: z.string().optional(),
});

type Schema = z.infer<typeof Schema>;

interface Props {
	gitlabId: string;
	/** Controlled mode; the built-in trigger button is hidden. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

type TestResult = { type: "success" | "error"; message: string } | null;

export const EditGitlabProvider = ({ gitlabId, open, onOpenChange }: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const { data: gitlab, refetch } = api.gitlab.one.useQuery(
		{
			gitlabId,
		},
		{
			enabled: !!gitlabId,
		},
	);
	const utils = api.useUtils();
	const { mutateAsync, error, isError, reset } =
		api.gitlab.update.useMutation();
	const { mutateAsync: testConnection, isPending } =
		api.gitlab.testConnection.useMutation();
	const [testResult, setTestResult] = useState<TestResult>(null);
	const form = useForm({
		defaultValues: {
			groupName: "",
			name: "",
			gitlabUrl: "https://gitlab.com",
			gitlabInternalUrl: "",
		},
		resolver: zodResolver(Schema),
	});

	const groupName = form.watch("groupName");

	useEffect(() => {
		if (!isOpen) return;
		form.reset({
			groupName: gitlab?.groupName || "",
			name: gitlab?.gitProvider.name || "",
			gitlabUrl: gitlab?.gitlabUrl || "",
			gitlabInternalUrl: gitlab?.gitlabInternalUrl || "",
		});
		setTestResult(null);
		reset();
	}, [form, isOpen, gitlab, reset]);

	const onSubmit = form.handleSubmit(async (data: Schema) => {
		await mutateAsync({
			gitlabId,
			gitProviderId: gitlab?.gitProviderId || "",
			groupName: data.groupName || "",
			name: data.name || "",
			gitlabUrl: data.gitlabUrl || "",
			gitlabInternalUrl: data.gitlabInternalUrl ?? null,
		})
			.then(async () => {
				await utils.gitProvider.getAll.invalidate();
				notify("success", { header: "Updated the GitLab provider" });
				setIsOpen(false);
				refetch();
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
				header="Edit GitLab provider"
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
										gitlabId,
										groupName: groupName || "",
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
							placeholder="https://gitlab.com"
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
