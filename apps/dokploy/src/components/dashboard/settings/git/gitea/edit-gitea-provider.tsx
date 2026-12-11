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
import { getGiteaOAuthUrl } from "~/utils/gitea-utils";

const formSchema = z.object({
	name: z.string().min(1, "Name is required"),
	giteaUrl: z.string().min(1, "Gitea URL is required"),
	giteaInternalUrl: z
		.union([z.string().url(), z.literal("")])
		.optional()
		.transform((v) => (v === "" ? undefined : v)),
	clientId: z.string().min(1, "Client ID is required"),
	clientSecret: z.string().min(1, "Client Secret is required"),
});

interface Props {
	giteaId: string;
	/** Controlled mode; the built-in trigger button is hidden. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

type TestResult = { type: "success" | "error"; message: string } | null;

export const EditGiteaProvider = ({ giteaId, open, onOpenChange }: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const isOpen = open ?? ownOpen;
	const setIsOpen = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const {
		data: gitea,
		isLoading,
		refetch,
	} = api.gitea.one.useQuery({ giteaId });
	const {
		mutateAsync,
		isPending: isUpdating,
		error,
		isError,
		reset,
	} = api.gitea.update.useMutation();
	const { mutateAsync: testConnection, isPending: isTesting } =
		api.gitea.testConnection.useMutation();
	const [testResult, setTestResult] = useState<TestResult>(null);
	const utils = api.useUtils();

	const form = useForm({
		resolver: zodResolver(formSchema),
		defaultValues: {
			name: "",
			giteaUrl: "https://gitea.com",
			giteaInternalUrl: "",
			clientId: "",
			clientSecret: "",
		},
	});

	useEffect(() => {
		if (gitea && isOpen) {
			form.reset({
				name: gitea.gitProvider?.name || "",
				giteaUrl: gitea.giteaUrl || "https://gitea.com",
				giteaInternalUrl: gitea.giteaInternalUrl || "",
				clientId: gitea.clientId || "",
				clientSecret: gitea.clientSecret || "",
			});
		}
	}, [gitea, form, isOpen]);

	useEffect(() => {
		if (!isOpen) return;
		setTestResult(null);
		reset();
	}, [isOpen, reset]);

	const onSubmit = form.handleSubmit(
		async (values: z.infer<typeof formSchema>) => {
			await mutateAsync({
				giteaId: giteaId,
				gitProviderId: gitea?.gitProvider?.gitProviderId || "",
				name: values.name,
				giteaUrl: values.giteaUrl,
				giteaInternalUrl: values.giteaInternalUrl ?? null,
				clientId: values.clientId,
				clientSecret: values.clientSecret,
			})
				.then(async () => {
					await utils.gitProvider.getAll.invalidate();
					notify("success", { header: "Updated the Gitea provider" });
					await refetch();
					setIsOpen(false);
				})
				.catch(() => {});
		},
	);

	const handleTestConnection = async () => {
		setTestResult(null);
		try {
			const result = await testConnection({ giteaId });
			setTestResult({ type: "success", message: result });
		} catch (error) {
			setTestResult({
				type: "error",
				message:
					(error instanceof Error && error.message) ||
					"Complete the OAuth authorization first.",
			});
		}
	};

	const authorize = () => window.open(getGiteaOAuthUrl(giteaId), "_blank");

	return (
		<>
			{open === undefined && (
				<Trigger onOpen={() => setIsOpen(true)}>
					<Button
						variant="icon"
						iconName="edit"
						ariaLabel="Edit provider"
						disabled={isLoading}
					/>
				</Trigger>
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				header="Edit Gitea provider"
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel="Save changes"
						onPrimary={() => void onSubmit()}
						loading={isUpdating}
						extra={
							<>
								<Button loading={isTesting} onClick={handleTestConnection}>
									Test connection
								</Button>
								<Button
									iconName="external"
									iconAlign="right"
									onClick={authorize}
								>
									Connect to Gitea
								</Button>
							</>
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
										: "Gitea isn't connected"
								}
								dismissible
								onDismiss={() => setTestResult(null)}
								action={
									testResult.type === "error" ? (
										<Button formAction="none" onClick={authorize}>
											Authorize now
										</Button>
									) : undefined
								}
							>
								{testResult.message}
							</Alert>
						)}
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="My Gitea"
						/>
						<RhfInput
							control={form.control}
							name="giteaUrl"
							label="Gitea URL"
							placeholder="https://gitea.example.com"
						/>
						<RhfInput
							control={form.control}
							name="giteaInternalUrl"
							label="Internal URL"
							optional
							placeholder="http://gitea:3000"
							description="Use when Gitea runs on the same instance as openhost. The OAuth token exchange then reaches Gitea over the internal network (for example a Docker service name)."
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
