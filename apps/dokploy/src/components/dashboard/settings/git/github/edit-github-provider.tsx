import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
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
	appName: z.string().min(1, {
		message: "App Name is required",
	}),
});

type Schema = z.infer<typeof Schema>;

interface Props {
	githubId: string;
	/** Controlled mode; the built-in trigger button is hidden. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

type TestResult = { type: "success" | "error"; message: string } | null;

export const EditGithubProvider = ({ githubId, open, onOpenChange }: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const { data: github } = api.github.one.useQuery(
		{
			githubId,
		},
		{
			enabled: !!githubId,
		},
	);
	const utils = api.useUtils();
	const { mutateAsync, error, isError, reset } =
		api.github.update.useMutation();
	const { mutateAsync: testConnection, isPending } =
		api.github.testConnection.useMutation();
	const [testResult, setTestResult] = useState<TestResult>(null);
	const form = useForm<Schema>({
		defaultValues: {
			name: "",
			appName: "",
		},
		resolver: zodResolver(Schema),
	});

	useEffect(() => {
		if (!isOpen) return;
		form.reset({
			name: github?.gitProvider.name || "",
			appName: github?.githubAppName || "",
		});
		setTestResult(null);
		reset();
	}, [form, isOpen, github, reset]);

	const onSubmit = form.handleSubmit(async (data) => {
		await mutateAsync({
			githubId,
			name: data.name || "",
			gitProviderId: github?.gitProviderId || "",
			githubAppName: data.appName || "",
		})
			.then(async () => {
				await utils.gitProvider.getAll.invalidate();
				notify("success", { header: "Updated the GitHub provider" });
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
				header="Edit GitHub provider"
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
										githubId,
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
							name="appName"
							label="App name"
							placeholder="my-personal"
						/>
						<FormField
							label="GitHub URL"
							constraintText="Set when the app was created and can't be changed: the app credentials belong to this instance."
						>
							<Input value={github?.githubUrl ?? ""} readOnly />
						</FormField>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
