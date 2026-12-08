import {
	STRONG_PASSWORD_MESSAGE,
	STRONG_PASSWORD_REGEX,
} from "@dokploy/server/utils/password-validation";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import Header from "@cloudscape-design/components/header";
import Icon from "@cloudscape-design/components/icon";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import {
	colorBackgroundCellShaded,
	colorBorderDividerDefault,
	colorBorderItemSelected,
} from "@cloudscape-design/design-tokens";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { Palette } from "lucide-react";
import {
	type ReactNode,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfCustom, RhfInput, RhfToggle } from "~/components/kit/rhf";
import { getAvatarType, isSolidColorAvatar } from "~/lib/avatar-utils";
import { generateSHA256Hash, getFallbackAvatarInitials } from "~/lib/utils";
import { api } from "~/utils/api";
import { Configure2FA } from "./configure-2fa";
import { Enable2FA } from "./enable-2fa";
import { ManagePasskeys } from "./manage-passkeys";

const profileSchema = z.object({
	email: z
		.string()
		.trim()
		.email("Enter a valid email address")
		.min(1, "Email is required"),
	password: z
		.string()
		.nullable()
		.refine((val) => !val || STRONG_PASSWORD_REGEX.test(val), {
			message: STRONG_PASSWORD_MESSAGE,
		}),
	currentPassword: z.string().nullable(),
	image: z.string().optional(),
	firstName: z.string().optional(),
	lastName: z.string().optional(),
	allowImpersonation: z.boolean().optional().default(false),
});

type Profile = z.infer<typeof profileSchema>;

const randomImages = [
	"/avatars/avatar-1.png",
	"/avatars/avatar-2.png",
	"/avatars/avatar-3.png",
	"/avatars/avatar-4.png",
	"/avatars/avatar-5.png",
	"/avatars/avatar-6.png",
	"/avatars/avatar-7.png",
	"/avatars/avatar-8.png",
	"/avatars/avatar-9.png",
	"/avatars/avatar-10.png",
	"/avatars/avatar-11.png",
	"/avatars/avatar-12.png",
];

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

const AvatarChoice = ({
	label,
	selected,
	onClick,
	background,
	children,
}: {
	label: string;
	selected: boolean;
	onClick: () => void;
	background?: string;
	children: ReactNode;
}) => (
	<button
		type="button"
		aria-label={label}
		aria-pressed={selected}
		title={label}
		onClick={onClick}
		className="flex size-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden p-0"
		style={{
			borderRadius: "50%",
			border: selected
				? `2px solid ${colorBorderItemSelected}`
				: `1px solid ${colorBorderDividerDefault}`,
			background: background ?? colorBackgroundCellShaded,
		}}
	>
		{children}
	</button>
);

const AvatarPicker = ({
	value,
	onChange,
	onError,
	initials,
	avatars,
}: {
	value: string | undefined;
	onChange: (value: string) => void;
	onError: (message: string) => void;
	initials: string;
	avatars: string[];
}) => {
	const fileInputRef = useRef<HTMLInputElement>(null);
	const colorInputRef = useRef<HTMLInputElement>(null);
	const type = getAvatarType(value);
	const isColor = isSolidColorAvatar(value);

	return (
		<div className="flex flex-wrap gap-2">
			<AvatarChoice
				label="Initials"
				selected={type === ""}
				onClick={() => onChange("")}
			>
				<Box fontWeight="bold" color="text-body-secondary">
					{initials}
				</Box>
			</AvatarChoice>
			<AvatarChoice
				label="Upload an image"
				selected={type === "upload"}
				onClick={() => fileInputRef.current?.click()}
			>
				{value?.startsWith("data:") ? (
					// biome-ignore lint/performance/noImgElement: a user-supplied data URL
					<img
						src={value}
						alt="Custom avatar"
						className="h-full w-full object-cover"
					/>
				) : (
					<Icon name="upload" variant="subtle" />
				)}
			</AvatarChoice>
			<input
				ref={fileInputRef}
				type="file"
				accept="image/*"
				className="hidden"
				onChange={(event) => {
					const file = event.target.files?.[0];
					event.target.value = "";
					if (!file) return;
					if (file.size > MAX_AVATAR_BYTES) {
						onError("Image size must be less than 2 MB");
						return;
					}
					const reader = new FileReader();
					reader.onload = (loaded) => {
						onChange(loaded.target?.result as string);
					};
					reader.readAsDataURL(file);
				}}
			/>
			<div className="relative">
				<AvatarChoice
					label="Solid colour"
					selected={type === "color"}
					onClick={() => colorInputRef.current?.click()}
					background={isColor ? value : undefined}
				>
					{!isColor && <Icon svg={<Palette />} variant="subtle" />}
				</AvatarChoice>
				<input
					ref={colorInputRef}
					type="color"
					tabIndex={-1}
					aria-hidden
					className="pointer-events-none absolute top-0 left-0 h-12 w-12 opacity-0"
					value={value?.startsWith("#") ? value : "#000000"}
					onChange={(event) => onChange(event.target.value)}
				/>
			</div>
			{avatars.map((image) => (
				<AvatarChoice
					key={image}
					label="Avatar"
					selected={type === image}
					onClick={() => onChange(image)}
				>
					{/* biome-ignore lint/performance/noImgElement: static avatar files */}
					<img src={image} alt="" className="h-full w-full object-cover" />
				</AvatarChoice>
			))}
		</div>
	);
};

export const ProfileForm = () => {
	const { data, refetch, isPending } = api.user.get.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();

	const {
		mutateAsync,
		isPending: isUpdating,
		isError,
		error,
	} = api.user.update.useMutation();
	const [gravatarHash, setGravatarHash] = useState<string | null>(null);

	const availableAvatars = useMemo(() => {
		if (gravatarHash === null) return randomImages;
		return randomImages.concat([
			`https://www.gravatar.com/avatar/${gravatarHash}`,
		]);
	}, [gravatarHash]);

	const form = useForm({
		defaultValues: {
			email: data?.user?.email || "",
			password: "",
			image: data?.user?.image || "",
			currentPassword: "",
			allowImpersonation: data?.user?.allowImpersonation || false,
			firstName: data?.user?.firstName || "",
			lastName: data?.user?.lastName || "",
		},
		resolver: zodResolver(profileSchema),
	});

	useEffect(() => {
		if (data) {
			form.reset(
				{
					email: data?.user?.email || "",
					password: form.getValues("password") || "",
					image: data?.user?.image || "",
					currentPassword: form.getValues("currentPassword") || "",
					allowImpersonation: data?.user?.allowImpersonation,
					firstName: data?.user?.firstName || "",
					lastName: data?.user?.lastName || "",
				},
				{
					keepValues: true,
				},
			);
			form.setValue("allowImpersonation", data?.user?.allowImpersonation);

			if (data.user.email) {
				generateSHA256Hash(data.user.email).then((hash) => {
					setGravatarHash(hash);
				});
			}
		}
	}, [form, data]);

	const onSubmit = async (values: Profile) => {
		try {
			await mutateAsync({
				email: values.email.toLowerCase(),
				password: values.password || undefined,
				image: values.image,
				currentPassword: values.currentPassword || undefined,
				allowImpersonation: values.allowImpersonation,
				firstName: values.firstName || undefined,
				lastName: values.lastName || undefined,
			});
			await refetch();
			notify("success", { header: "Updated your profile" });
			form.reset({
				email: values.email,
				password: "",
				image: values.image,
				currentPassword: "",
				firstName: values.firstName || "",
				lastName: values.lastName || "",
			});
		} catch {
			// The mutation error is shown above the form.
		}
	};

	const submit = form.handleSubmit(onSubmit);

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Change the details of your profile."
					actions={
						<SpaceBetween direction="horizontal" size="xs">
							<ManagePasskeys />
							{!data?.user.twoFactorEnabled ? <Enable2FA /> : <Configure2FA />}
						</SpaceBetween>
					}
				>
					Account
				</Header>
			}
		>
			{isPending ? (
				<StatusIndicator type="loading">Loading</StatusIndicator>
			) : (
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void submit();
					}}
				>
					<Form
						errorText={isError ? error?.message : undefined}
						actions={
							<Button
								variant="primary"
								loading={isUpdating}
								onClick={() => void submit()}
							>
								Save changes
							</Button>
						}
					>
						<SpaceBetween size="l">
							<ColumnLayout columns={2}>
								<RhfInput
									control={form.control}
									name="firstName"
									label="First name"
									placeholder="John"
								/>
								<RhfInput
									control={form.control}
									name="lastName"
									label="Last name"
									placeholder="Doe"
								/>
							</ColumnLayout>
							<RhfInput
								control={form.control}
								name="email"
								label="Email"
								type="email"
								placeholder="Email"
							/>
							<ColumnLayout columns={2}>
								<RhfInput
									control={form.control}
									name="currentPassword"
									label="Current password"
									type="password"
									placeholder="Current password"
								/>
								<RhfInput
									control={form.control}
									name="password"
									label="New password"
									type="password"
									placeholder="New password"
								/>
							</ColumnLayout>
							<RhfCustom
								control={form.control}
								name="image"
								label="Avatar"
								render={({ value, onChange }) => (
									<AvatarPicker
										value={value as string | undefined}
										onChange={(next) => {
											form.clearErrors("image");
											onChange(next);
										}}
										onError={(message) =>
											form.setError("image", { message })
										}
										initials={getFallbackAvatarInitials(
											`${data?.user?.firstName} ${data?.user?.lastName}`.trim(),
										)}
										avatars={availableAvatars}
									/>
								)}
							/>
							{isCloud && (
								<RhfToggle
									control={form.control}
									name="allowImpersonation"
									label="Allow impersonation"
									description="Let Dokploy Cloud administrators temporarily access your account to troubleshoot and resolve issues you report."
								/>
							)}
						</SpaceBetween>
					</Form>
				</form>
			)}
		</Container>
	);
};
