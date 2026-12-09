import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Modal from "@cloudscape-design/components/modal";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfCustom, RhfInput } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";

const AddRegistrySchema = z.object({
	registryName: z.string().min(1, {
		message: "Registry name is required",
	}),
	username: z.string().min(1, {
		message: "Username is required",
	}),
	password: z.string(),
	registryUrl: z
		.string()
		.optional()
		.refine(
			(val) => {
				// If empty or undefined, skip validation (field is optional)
				if (!val || val.trim().length === 0) {
					return true;
				}
				// Validate that it's a valid hostname (no protocol, no path, optional port)
				// Valid formats: example.com, registry.example.com, [::1], example.com:5000
				// Invalid: https://example.com, example.com/path
				const trimmed = val.trim();
				// Check for protocol or path - these are not allowed
				if (/^https?:\/\//i.test(trimmed) || trimmed.includes("/")) {
					return false;
				}
				// Basic hostname validation: allow alphanumeric, dots, hyphens, underscores, and IPv6 in brackets
				// Allow optional port at the end
				const hostnameRegex =
					/^(?:\[[^\]]+\]|[a-zA-Z0-9](?:[a-zA-Z0-9._-]{0,253}[a-zA-Z0-9])?)(?::\d+)?$/;
				return hostnameRegex.test(trimmed);
			},
			{
				message:
					"Invalid registry URL. Please enter only the hostname (e.g., example.com or registry.example.com). Do not include protocol (https://) or paths.",
			},
		),
	imagePrefix: z.string(),
	serverId: z.string().optional(),
	isEditing: z.boolean().optional(),
});

type AddRegistry = z.infer<typeof AddRegistrySchema>;

interface Props {
	registryId?: string;
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const HandleRegistry = ({
	registryId,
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

	const { data: registry } = api.registry.one.useQuery(
		{
			registryId: registryId || "",
		},
		{
			enabled: !!registryId,
		},
	);

	const { data: isCloud } = api.settings.isCloud.useQuery();

	const { mutateAsync, error, isError } = registryId
		? api.registry.update.useMutation()
		: api.registry.create.useMutation();
	const { data: deployServers } = api.server.withSSHKey.useQuery();
	const { data: buildServers } = api.server.buildServers.useQuery();
	const servers = [...(deployServers || []), ...(buildServers || [])];
	const {
		mutateAsync: testRegistry,
		isPending,
		error: testRegistryError,
		isError: testRegistryIsError,
	} = api.registry.testRegistry.useMutation();
	const {
		mutateAsync: testRegistryById,
		isPending: isPendingById,
		error: testRegistryByIdError,
		isError: testRegistryByIdIsError,
	} = api.registry.testRegistryById.useMutation();
	const form = useForm<AddRegistry>({
		defaultValues: {
			username: "",
			password: "",
			registryUrl: "",
			imagePrefix: "",
			registryName: "",
			serverId: "",
			isEditing: !!registryId,
		},
		resolver: zodResolver(
			AddRegistrySchema.refine(
				(data) => {
					// When creating a new registry, password is required
					if (
						!data.isEditing &&
						(!data.password || data.password.length === 0)
					) {
						return false;
					}
					return true;
				},
				{
					message: "Password is required",
					path: ["password"],
				},
			),
		),
	});

	const password = form.watch("password");
	const username = form.watch("username");
	const registryUrl = form.watch("registryUrl");
	const registryName = form.watch("registryName");
	const imagePrefix = form.watch("imagePrefix");
	const serverId = form.watch("serverId");
	const selectedServer = servers?.find(
		(server) => server.serverId === serverId,
	);

	useEffect(() => {
		if (registry) {
			form.reset({
				username: registry.username,
				password: "",
				registryUrl: registry.registryUrl,
				imagePrefix: registry.imagePrefix || "",
				registryName: registry.registryName,
				isEditing: true,
			});
		} else {
			form.reset({
				username: "",
				password: "",
				registryUrl: "",
				imagePrefix: "",
				serverId: "",
				isEditing: false,
			});
		}
	}, [form, form.reset, form.formState.isSubmitSuccessful, registry]);

	const onSubmit = async (data: AddRegistry) => {
		const payload: any = {
			registryName: data.registryName,
			username: data.username,
			registryUrl: data.registryUrl || "",
			registryType: "cloud",
			imagePrefix: data.imagePrefix,
			serverId: data.serverId,
			registryId: registryId || "",
		};

		// Only include password if it's been provided (not empty)
		// When editing, empty password means "keep the existing password"
		if (data.password && data.password.length > 0) {
			payload.password = data.password;
		}

		await mutateAsync(payload)
			.then(async (_data) => {
				await utils.registry.all.invalidate();
				notify("success", {
					header: registryId ? "Registry updated" : "Registry added",
				});
				setIsOpen(false);
			})
			.catch(() => {
				notify("error", {
					header: registryId
						? "Couldn't update the registry"
						: "Couldn't add the registry",
				});
			});
	};

	const handleTest = async () => {
		// When editing with empty password, use the existing password from DB
		if (registryId && (!password || password.length === 0)) {
			await testRegistryById({
				registryId: registryId || "",
				...(serverId && { serverId }),
			})
				.then((data) => {
					if (data) {
						notify("success", { header: "Registry connection works" });
					} else {
						notify("error", { header: "Registry test failed" });
					}
				})
				.catch(() => {
					notify("error", { header: "Couldn't test the registry" });
				});
			return;
		}

		// When creating, password is required
		if (!registryId && (!password || password.length === 0)) {
			form.setError("password", {
				type: "manual",
				message: "Password is required",
			});
			return;
		}

		// When creating or editing with new password, validate and test with provided credentials
		const validationResult = AddRegistrySchema.safeParse({
			username,
			password,
			registryUrl,
			registryName: "openhost registry",
			imagePrefix,
			serverId,
			isEditing: !!registryId,
		});

		if (!validationResult.success) {
			for (const issue of validationResult.error.issues) {
				form.setError(issue.path[0] as any, {
					type: "manual",
					message: issue.message,
				});
			}
			return;
		}

		await testRegistry({
			username: username,
			password: password,
			registryUrl: registryUrl || "",
			registryName: registryName,
			registryType: "cloud",
			imagePrefix: imagePrefix,
			serverId: serverId,
		})
			.then((data) => {
				if (data) {
					notify("success", { header: "Registry connection works" });
				} else {
					notify("error", { header: "Registry test failed" });
				}
			})
			.catch(() => {
				notify("error", { header: "Couldn't test the registry" });
			});
	};

	const serverOptions: SelectProps.Options = [
		...(deployServers?.length
			? [
					{
						label: "Deploy servers",
						options: deployServers.map((s) => ({
							value: s.serverId,
							label: s.name,
						})),
					},
				]
			: []),
		...(buildServers?.length
			? [
					{
						label: "Build servers",
						options: buildServers.map((s) => ({
							value: s.serverId,
							label: s.name,
						})),
					},
				]
			: []),
		{ value: "none", label: "None" },
	];
	const flatServerOptions = serverOptions.flatMap((o) =>
		"options" in o ? o.options : [o],
	);

	const serverDescription =
		serverId && serverId !== "none" && selectedServer
			? `Authenticates on ${selectedServer.name}, where this registry becomes available.`
			: isCloud
				? "Choose the server that authenticates with the registry."
				: "Where to authenticate with the registry. Defaults to the openhost server.";

	const errorMessage =
		testRegistryError?.message ||
		testRegistryByIdError?.message ||
		error?.message;

	const c = form.control;

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setIsOpen(true)}>{children}</Trigger>
			) : (
				!registryId &&
				open === undefined && (
					<Button variant="primary" onClick={() => setIsOpen(true)}>
						Add registry
					</Button>
				)
			)}
			<Modal
				visible={isOpen}
				onDismiss={() => setIsOpen(false)}
				size="large"
				header={registryId ? "Edit registry" : "Add registry"}
				footer={
					<ModalFooter
						onCancel={() => setIsOpen(false)}
						primaryLabel={registryId ? "Save" : "Add"}
						onPrimary={form.handleSubmit(onSubmit)}
						loading={form.formState.isSubmitting}
						extra={
							<Button loading={isPending || isPendingById} onClick={handleTest}>
								Test connection
							</Button>
						}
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
						{(isError || testRegistryIsError || testRegistryByIdIsError) && (
							<AlertBlock type="error">{errorMessage}</AlertBlock>
						)}
						<ColumnLayout columns={2}>
							<RhfInput
								control={c}
								name="registryName"
								label="Name"
								placeholder="My registry"
							/>
							<RhfInput control={c} name="username" label="Username" />
							<RhfInput
								control={c}
								name="password"
								type="password"
								label="Password"
								optional={!!registryId}
								description={
									registryId
										? "Leave blank to keep the current password."
										: undefined
								}
							/>
							<RhfInput
								control={c}
								name="imagePrefix"
								label="Image prefix"
								optional
							/>
						</ColumnLayout>
						<RhfInput
							control={c}
							name="registryUrl"
							label="Registry URL"
							description="Hostname only, without https:// or a path."
							placeholder="aws_account_id.dkr.ecr.us-west-2.amazonaws.com"
						/>
						<RhfCustom
							control={c}
							name="serverId"
							label="Server"
							optional={!isCloud}
							description={serverDescription}
							render={({ value, onChange }) => (
								<Select
									placeholder="Choose a server"
									selectedOption={
										flatServerOptions.find((o) => o.value === value) ?? null
									}
									onChange={({ detail }) =>
										onChange(detail.selectedOption.value)
									}
									options={serverOptions}
								/>
							)}
						/>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
