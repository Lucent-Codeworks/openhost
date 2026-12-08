import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Icon from "@cloudscape-design/components/icon";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tiles from "@cloudscape-design/components/tiles";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import {
	type Control,
	Controller,
	type FieldPath,
	type FieldValues,
	useFieldArray,
	useForm,
} from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import {
	DiscordIcon,
	GotifyIcon,
	LarkIcon,
	MattermostIcon,
	NtfyIcon,
	PushoverIcon,
	ResendIcon,
	SlackIcon,
	TeamsIcon,
	TelegramIcon,
} from "~/components/icons/notification-icons";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfToggle } from "~/components/kit/rhf";
import { Trigger } from "~/components/kit/trigger";
import { api } from "~/utils/api";

const notificationBaseSchema = z.object({
	name: z.string().min(1, {
		message: "Name is required",
	}),
	appDeploy: z.boolean().default(false),
	appBuildError: z.boolean().default(false),
	databaseBackup: z.boolean().default(false),
	dokployBackup: z.boolean().default(false),
	volumeBackup: z.boolean().default(false),
	dokployRestart: z.boolean().default(false),
	dockerCleanup: z.boolean().default(false),
	serverThreshold: z.boolean().default(false),
});

export const notificationSchema = z.discriminatedUnion("type", [
	z
		.object({
			type: z.literal("slack"),
			webhookUrl: z.string().min(1, { message: "Webhook URL is required" }),
			channel: z.string(),
		})
		.merge(notificationBaseSchema),
	z
		.object({
			type: z.literal("telegram"),
			botToken: z.string().min(1, { message: "Bot Token is required" }),
			chatId: z.string().min(1, { message: "Chat ID is required" }),
			messageThreadId: z.string().optional(),
		})
		.merge(notificationBaseSchema),
	z
		.object({
			type: z.literal("discord"),
			webhookUrl: z.string().min(1, { message: "Webhook URL is required" }),
			decoration: z.boolean().default(true),
		})
		.merge(notificationBaseSchema),
	z
		.object({
			type: z.literal("email"),
			smtpServer: z.string().min(1, { message: "SMTP Server is required" }),
			smtpPort: z.number().min(1, { message: "SMTP Port is required" }),
			username: z.string().min(1, { message: "Username is required" }),
			password: z.string().min(1, { message: "Password is required" }),
			fromAddress: z.string().min(1, { message: "From Address is required" }),
			toAddresses: z
				.array(
					z.string().trim().min(1, { message: "Email is required" }).email({
						message: "Email is invalid",
					}),
				)
				.min(1, { message: "At least one email is required" }),
		})
		.merge(notificationBaseSchema),
	z
		.object({
			type: z.literal("resend"),
			apiKey: z.string().min(1, { message: "API Key is required" }),
			fromAddress: z
				.string()
				.trim()
				.min(1, { message: "From Address is required" })
				.email({ message: "Email is invalid" }),
			toAddresses: z
				.array(
					z.string().trim().min(1, { message: "Email is required" }).email({
						message: "Email is invalid",
					}),
				)
				.min(1, { message: "At least one email is required" }),
		})
		.merge(notificationBaseSchema),
	z
		.object({
			type: z.literal("gotify"),
			serverUrl: z.string().min(1, { message: "Server URL is required" }),
			appToken: z.string().min(1, { message: "App Token is required" }),
			priority: z.number().min(1).max(10).default(5),
			decoration: z.boolean().default(true),
		})
		.merge(notificationBaseSchema),
	z
		.object({
			type: z.literal("ntfy"),
			serverUrl: z.string().min(1, { message: "Server URL is required" }),
			topic: z.string().min(1, { message: "Topic is required" }),
			accessToken: z.string().optional(),
			priority: z.number().min(1).max(5).default(3),
		})
		.merge(notificationBaseSchema),
	z
		.object({
			type: z.literal("mattermost"),
			webhookUrl: z.string().min(1, { message: "Webhook URL is required" }),
			channel: z.string().optional(),
			username: z.string().optional(),
		})
		.merge(notificationBaseSchema),
	z
		.object({
			type: z.literal("pushover"),
			userKey: z.string().min(1, { message: "User Key is required" }),
			apiToken: z.string().min(1, { message: "API Token is required" }),
			priority: z.number().min(-2).max(2).default(0),
			retry: z.number().min(30).nullish(),
			expire: z.number().min(1).max(10800).nullish(),
		})
		.merge(notificationBaseSchema),
	z
		.object({
			type: z.literal("custom"),
			endpoint: z.string().min(1, { message: "Endpoint URL is required" }),
			headers: z
				.array(
					z.object({
						key: z.string(),
						value: z.string(),
					}),
				)
				.optional()
				.default([]),
		})
		.merge(notificationBaseSchema),
	z
		.object({
			type: z.literal("lark"),
			webhookUrl: z.string().min(1, { message: "Webhook URL is required" }),
		})
		.merge(notificationBaseSchema),
	z
		.object({
			type: z.literal("teams"),
			webhookUrl: z.string().min(1, { message: "Webhook URL is required" }),
		})
		.merge(notificationBaseSchema),
]);

const brand = (logo: ReactNode) => (
	<span className="flex size-8 items-center justify-center">{logo}</span>
);

export const notificationsMap = {
	slack: { icon: brand(<SlackIcon className="size-7" />), label: "Slack" },
	telegram: {
		icon: brand(<TelegramIcon className="size-8" />),
		label: "Telegram",
	},
	discord: {
		icon: brand(<DiscordIcon className="size-8" />),
		label: "Discord",
	},
	lark: { icon: brand(<LarkIcon className="size-8" />), label: "Lark" },
	teams: {
		icon: brand(<TeamsIcon className="size-8" />),
		label: "Microsoft Teams",
	},
	email: { icon: brand(<Icon name="envelope" size="large" />), label: "Email" },
	resend: { icon: brand(<ResendIcon className="size-7" />), label: "Resend" },
	gotify: { icon: brand(<GotifyIcon className="size-7" />), label: "Gotify" },
	ntfy: { icon: brand(<NtfyIcon className="size-7" />), label: "ntfy" },
	mattermost: {
		icon: brand(<MattermostIcon className="size-7" />),
		label: "Mattermost",
	},
	pushover: {
		icon: brand(<PushoverIcon className="size-7" />),
		label: "Pushover",
	},
	custom: { icon: brand(<Icon name="edit" size="large" />), label: "Custom" },
};

export type NotificationType = keyof typeof notificationsMap;

export type NotificationSchema = z.infer<typeof notificationSchema>;

interface Props {
	notificationId?: string;
	/** Replaces the default trigger button. */
	children?: ReactNode;
	/** Controlled mode; without children no trigger is rendered. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

const headersToRecord = (headers?: { key: string; value: string }[]) =>
	headers && headers.length > 0
		? headers.reduce(
				(acc, { key, value }) => {
					if (key.trim()) acc[key] = value;
					return acc;
				},
				{} as Record<string, string>,
			)
		: undefined;

export const HandleNotifications = ({
	notificationId,
	children,
	open,
	onOpenChange,
}: Props) => {
	const utils = api.useUtils();
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const [testResult, setTestResult] = useState<{
		ok: boolean;
		message: string;
	} | null>(null);
	const { data: isCloud } = api.settings.isCloud.useQuery();

	const { data: notification } = api.notification.one.useQuery(
		{
			notificationId: notificationId || "",
		},
		{
			enabled: !!notificationId,
		},
	);
	const { mutateAsync: testSlackConnection, isPending: isLoadingSlack } =
		api.notification.testSlackConnection.useMutation();
	const { mutateAsync: testTelegramConnection, isPending: isLoadingTelegram } =
		api.notification.testTelegramConnection.useMutation();
	const { mutateAsync: testDiscordConnection, isPending: isLoadingDiscord } =
		api.notification.testDiscordConnection.useMutation();
	const { mutateAsync: testEmailConnection, isPending: isLoadingEmail } =
		api.notification.testEmailConnection.useMutation();
	const { mutateAsync: testResendConnection, isPending: isLoadingResend } =
		api.notification.testResendConnection.useMutation();
	const { mutateAsync: testGotifyConnection, isPending: isLoadingGotify } =
		api.notification.testGotifyConnection.useMutation();
	const { mutateAsync: testNtfyConnection, isPending: isLoadingNtfy } =
		api.notification.testNtfyConnection.useMutation();
	const {
		mutateAsync: testMattermostConnection,
		isPending: isLoadingMattermost,
	} = api.notification.testMattermostConnection.useMutation();
	const { mutateAsync: testLarkConnection, isPending: isLoadingLark } =
		api.notification.testLarkConnection.useMutation();
	const { mutateAsync: testTeamsConnection, isPending: isLoadingTeams } =
		api.notification.testTeamsConnection.useMutation();
	const { mutateAsync: testCustomConnection, isPending: isLoadingCustom } =
		api.notification.testCustomConnection.useMutation();
	const { mutateAsync: testPushoverConnection, isPending: isLoadingPushover } =
		api.notification.testPushoverConnection.useMutation();

	const customMutation = notificationId
		? api.notification.updateCustom.useMutation()
		: api.notification.createCustom.useMutation();
	const slackMutation = notificationId
		? api.notification.updateSlack.useMutation()
		: api.notification.createSlack.useMutation();
	const telegramMutation = notificationId
		? api.notification.updateTelegram.useMutation()
		: api.notification.createTelegram.useMutation();
	const discordMutation = notificationId
		? api.notification.updateDiscord.useMutation()
		: api.notification.createDiscord.useMutation();
	const emailMutation = notificationId
		? api.notification.updateEmail.useMutation()
		: api.notification.createEmail.useMutation();
	const resendMutation = notificationId
		? api.notification.updateResend.useMutation()
		: api.notification.createResend.useMutation();
	const gotifyMutation = notificationId
		? api.notification.updateGotify.useMutation()
		: api.notification.createGotify.useMutation();
	const ntfyMutation = notificationId
		? api.notification.updateNtfy.useMutation()
		: api.notification.createNtfy.useMutation();
	const mattermostMutation = notificationId
		? api.notification.updateMattermost.useMutation()
		: api.notification.createMattermost.useMutation();
	const larkMutation = notificationId
		? api.notification.updateLark.useMutation()
		: api.notification.createLark.useMutation();
	const teamsMutation = notificationId
		? api.notification.updateTeams.useMutation()
		: api.notification.createTeams.useMutation();
	const pushoverMutation = notificationId
		? api.notification.updatePushover.useMutation()
		: api.notification.createPushover.useMutation();

	const form = useForm({
		defaultValues: {
			type: "slack",
			webhookUrl: "",
			channel: "",
			name: "",
		},
		resolver: zodResolver(notificationSchema),
	});
	const type = form.watch("type");
	const priority = form.watch("priority");

	const { fields, append, remove } = useFieldArray({
		control: form.control,
		name: "toAddresses" as never,
	});

	const {
		fields: headerFields,
		append: appendHeader,
		remove: removeHeader,
	} = useFieldArray({
		control: form.control,
		name: "headers" as never,
	});

	useEffect(() => {
		if ((type === "email" || type === "resend") && fields.length === 0) {
			append("");
		}
	}, [type, append, fields.length]);

	useEffect(() => {
		if (notification) {
			if (notification.notificationType === "slack") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					volumeBackup: notification.volumeBackup,
					dockerCleanup: notification.dockerCleanup,
					webhookUrl: notification.slack?.webhookUrl,
					channel: notification.slack?.channel || "",
					name: notification.name,
					type: notification.notificationType,
					serverThreshold: notification.serverThreshold,
				});
			} else if (notification.notificationType === "telegram") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					volumeBackup: notification.volumeBackup,
					botToken: notification.telegram?.botToken,
					messageThreadId: notification.telegram?.messageThreadId || "",
					chatId: notification.telegram?.chatId,
					type: notification.notificationType,
					name: notification.name,
					dockerCleanup: notification.dockerCleanup,
					serverThreshold: notification.serverThreshold,
				});
			} else if (notification.notificationType === "discord") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					volumeBackup: notification.volumeBackup,
					type: notification.notificationType,
					webhookUrl: notification.discord?.webhookUrl,
					decoration: notification.discord?.decoration ?? undefined,
					name: notification.name,
					dockerCleanup: notification.dockerCleanup,
					serverThreshold: notification.serverThreshold,
				});
			} else if (notification.notificationType === "email") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					volumeBackup: notification.volumeBackup,
					type: notification.notificationType,
					smtpServer: notification.email?.smtpServer,
					smtpPort: notification.email?.smtpPort,
					username: notification.email?.username,
					password: notification.email?.password,
					toAddresses: notification.email?.toAddresses,
					fromAddress: notification.email?.fromAddress,
					name: notification.name,
					dockerCleanup: notification.dockerCleanup,
					serverThreshold: notification.serverThreshold,
				});
			} else if (notification.notificationType === "resend") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					volumeBackup: notification.volumeBackup,
					type: notification.notificationType,
					apiKey: notification.resend?.apiKey,
					toAddresses: notification.resend?.toAddresses,
					fromAddress: notification.resend?.fromAddress,
					name: notification.name,
					dockerCleanup: notification.dockerCleanup,
					serverThreshold: notification.serverThreshold,
				});
			} else if (notification.notificationType === "gotify") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					volumeBackup: notification.volumeBackup,
					type: notification.notificationType,
					appToken: notification.gotify?.appToken,
					decoration: notification.gotify?.decoration ?? undefined,
					priority: notification.gotify?.priority,
					serverUrl: notification.gotify?.serverUrl,
					name: notification.name,
					dockerCleanup: notification.dockerCleanup,
					serverThreshold: notification.serverThreshold,
				});
			} else if (notification.notificationType === "ntfy") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					volumeBackup: notification.volumeBackup,
					type: notification.notificationType,
					accessToken: notification.ntfy?.accessToken || "",
					topic: notification.ntfy?.topic,
					priority: notification.ntfy?.priority,
					serverUrl: notification.ntfy?.serverUrl,
					name: notification.name,
					dockerCleanup: notification.dockerCleanup,
					serverThreshold: notification.serverThreshold,
				});
			} else if (notification.notificationType === "mattermost") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					volumeBackup: notification.volumeBackup,
					type: notification.notificationType,
					webhookUrl: notification.mattermost?.webhookUrl,
					channel: notification.mattermost?.channel || "",
					username: notification.mattermost?.username || "",
					name: notification.name,
					dockerCleanup: notification.dockerCleanup,
					serverThreshold: notification.serverThreshold,
				});
			} else if (notification.notificationType === "lark") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					type: notification.notificationType,
					webhookUrl: notification.lark?.webhookUrl,
					name: notification.name,
					dockerCleanup: notification.dockerCleanup,
					volumeBackup: notification.volumeBackup,
					serverThreshold: notification.serverThreshold,
				});
			} else if (notification.notificationType === "teams") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					volumeBackup: notification.volumeBackup,
					type: notification.notificationType,
					webhookUrl: notification.teams?.webhookUrl,
					name: notification.name,
					dockerCleanup: notification.dockerCleanup,
					serverThreshold: notification.serverThreshold,
				});
			} else if (notification.notificationType === "custom") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					type: notification.notificationType,
					endpoint: notification.custom?.endpoint || "",
					headers: notification.custom?.headers
						? Object.entries(notification.custom.headers).map(
								([key, value]) => ({
									key,
									value,
								}),
							)
						: [],
					name: notification.name,
					volumeBackup: notification.volumeBackup,
					dockerCleanup: notification.dockerCleanup,
					serverThreshold: notification.serverThreshold,
				});
			} else if (notification.notificationType === "pushover") {
				form.reset({
					appBuildError: notification.appBuildError,
					appDeploy: notification.appDeploy,
					dokployRestart: notification.dokployRestart,
					databaseBackup: notification.databaseBackup,
					dokployBackup: notification.dokployBackup,
					volumeBackup: notification.volumeBackup,
					type: notification.notificationType,
					userKey: notification.pushover?.userKey,
					apiToken: notification.pushover?.apiToken,
					priority: notification.pushover?.priority,
					retry: notification.pushover?.retry ?? undefined,
					expire: notification.pushover?.expire ?? undefined,
					name: notification.name,
					dockerCleanup: notification.dockerCleanup,
					serverThreshold: notification.serverThreshold,
				});
			}
		} else {
			form.reset();
		}
	}, [form, form.reset, form.formState.isSubmitSuccessful, notification]);

	const activeMutation = {
		slack: slackMutation,
		telegram: telegramMutation,
		discord: discordMutation,
		email: emailMutation,
		resend: resendMutation,
		gotify: gotifyMutation,
		ntfy: ntfyMutation,
		mattermost: mattermostMutation,
		lark: larkMutation,
		teams: teamsMutation,
		custom: customMutation,
		pushover: pushoverMutation,
	};

	const onSubmit = async (data: NotificationSchema) => {
		const {
			appBuildError,
			appDeploy,
			dokployRestart,
			databaseBackup,
			dokployBackup,
			volumeBackup,
			dockerCleanup,
			serverThreshold,
		} = data;
		let promise: Promise<unknown> | null = null;
		if (data.type === "slack") {
			promise = slackMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				webhookUrl: data.webhookUrl,
				channel: data.channel,
				name: data.name,
				dockerCleanup: dockerCleanup,
				slackId: notification?.slackId || "",
				notificationId: notificationId || "",
				serverThreshold: serverThreshold,
			});
		} else if (data.type === "telegram") {
			promise = telegramMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				botToken: data.botToken,
				messageThreadId: data.messageThreadId || "",
				chatId: data.chatId,
				name: data.name,
				dockerCleanup: dockerCleanup,
				notificationId: notificationId || "",
				telegramId: notification?.telegramId || "",
				serverThreshold: serverThreshold,
			});
		} else if (data.type === "discord") {
			promise = discordMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				webhookUrl: data.webhookUrl,
				decoration: data.decoration,
				name: data.name,
				dockerCleanup: dockerCleanup,
				notificationId: notificationId || "",
				discordId: notification?.discordId || "",
				serverThreshold: serverThreshold,
			});
		} else if (data.type === "email") {
			promise = emailMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				smtpServer: data.smtpServer,
				smtpPort: data.smtpPort,
				username: data.username,
				password: data.password,
				fromAddress: data.fromAddress,
				toAddresses: data.toAddresses,
				name: data.name,
				dockerCleanup: dockerCleanup,
				notificationId: notificationId || "",
				emailId: notification?.emailId || "",
				serverThreshold: serverThreshold,
			});
		} else if (data.type === "resend") {
			promise = resendMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				apiKey: data.apiKey,
				fromAddress: data.fromAddress,
				toAddresses: data.toAddresses,
				name: data.name,
				dockerCleanup: dockerCleanup,
				notificationId: notificationId || "",
				resendId: notification?.resendId || "",
				serverThreshold: serverThreshold,
			});
		} else if (data.type === "gotify") {
			promise = gotifyMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				serverUrl: data.serverUrl,
				appToken: data.appToken,
				priority: data.priority,
				name: data.name,
				dockerCleanup: dockerCleanup,
				decoration: data.decoration,
				serverThreshold: serverThreshold,
				notificationId: notificationId || "",
				gotifyId: notification?.gotifyId || "",
			});
		} else if (data.type === "ntfy") {
			promise = ntfyMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				serverUrl: data.serverUrl,
				accessToken: data.accessToken || "",
				topic: data.topic,
				priority: data.priority,
				name: data.name,
				dockerCleanup: dockerCleanup,
				serverThreshold: serverThreshold,
				notificationId: notificationId || "",
				ntfyId: notification?.ntfyId || "",
			});
		} else if (data.type === "mattermost") {
			promise = mattermostMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				webhookUrl: data.webhookUrl,
				channel: data.channel || undefined,
				username: data.username || undefined,
				name: data.name,
				dockerCleanup: dockerCleanup,
				notificationId: notificationId || "",
				mattermostId: notification?.mattermostId || "",
				serverThreshold: serverThreshold,
			});
		} else if (data.type === "lark") {
			promise = larkMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				webhookUrl: data.webhookUrl,
				name: data.name,
				dockerCleanup: dockerCleanup,
				notificationId: notificationId || "",
				larkId: notification?.larkId || "",
				serverThreshold: serverThreshold,
			});
		} else if (data.type === "teams") {
			promise = teamsMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				webhookUrl: data.webhookUrl,
				name: data.name,
				dockerCleanup: dockerCleanup,
				notificationId: notificationId || "",
				teamsId: notification?.teamsId || "",
				serverThreshold: serverThreshold,
			});
		} else if (data.type === "custom") {
			promise = customMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				endpoint: data.endpoint,
				headers: headersToRecord(data.headers),
				name: data.name,
				dockerCleanup: dockerCleanup,
				serverThreshold: serverThreshold,
				notificationId: notificationId || "",
				customId: notification?.customId || "",
			});
		} else if (data.type === "pushover") {
			if (data.priority === 2 && (data.retry == null || data.expire == null)) {
				form.setError("retry", {
					message: "Retry and expire are required for emergency priority (2)",
				});
				return;
			}
			promise = pushoverMutation.mutateAsync({
				appBuildError: appBuildError,
				appDeploy: appDeploy,
				dokployRestart: dokployRestart,
				databaseBackup: databaseBackup,
				dokployBackup: dokployBackup,
				volumeBackup: volumeBackup,
				userKey: data.userKey,
				apiToken: data.apiToken,
				priority: data.priority,
				retry: data.priority === 2 ? data.retry : undefined,
				expire: data.priority === 2 ? data.expire : undefined,
				name: data.name,
				dockerCleanup: dockerCleanup,
				serverThreshold: serverThreshold,
				notificationId: notificationId || "",
				pushoverId: notification?.pushoverId || "",
			});
		}

		if (promise) {
			await promise
				.then(async () => {
					notify("success", {
						header: notificationId
							? `Updated notification ${data.name}`
							: `Created notification ${data.name}`,
					});
					form.reset({
						type: "slack",
						webhookUrl: "",
					});
					setVisible(false);
					await utils.notification.all.invalidate();
					if (notificationId) {
						await utils.notification.one.invalidate({ notificationId });
					}
				})
				.catch(() => {
					// The mutation error is shown in the modal.
				});
		}
	};

	const runTest = async () => {
		setTestResult(null);
		const isValid = await form.trigger();
		if (!isValid) return;

		const data = form.getValues();

		try {
			if (data.type === "slack") {
				await testSlackConnection({
					webhookUrl: data.webhookUrl,
					channel: data.channel,
				});
			} else if (data.type === "telegram") {
				await testTelegramConnection({
					botToken: data.botToken,
					chatId: data.chatId,
					messageThreadId: data.messageThreadId || "",
				});
			} else if (data.type === "discord") {
				await testDiscordConnection({
					webhookUrl: data.webhookUrl,
					decoration: data.decoration,
				});
			} else if (data.type === "email") {
				await testEmailConnection({
					smtpServer: data.smtpServer,
					smtpPort: data.smtpPort,
					username: data.username,
					password: data.password,
					fromAddress: data.fromAddress,
					toAddresses: data.toAddresses,
				});
			} else if (data.type === "resend") {
				await testResendConnection({
					apiKey: data.apiKey,
					fromAddress: data.fromAddress,
					toAddresses: data.toAddresses,
				});
			} else if (data.type === "gotify") {
				await testGotifyConnection({
					serverUrl: data.serverUrl,
					appToken: data.appToken,
					priority: data.priority ?? 0,
					decoration: data.decoration,
				});
			} else if (data.type === "ntfy") {
				await testNtfyConnection({
					serverUrl: data.serverUrl,
					topic: data.topic,
					accessToken: data.accessToken || "",
					priority: data.priority ?? 0,
				});
			} else if (data.type === "mattermost") {
				await testMattermostConnection({
					webhookUrl: data.webhookUrl,
					channel: data.channel || undefined,
					username: data.username || undefined,
				});
			} else if (data.type === "lark") {
				await testLarkConnection({
					webhookUrl: data.webhookUrl,
				});
			} else if (data.type === "teams") {
				await testTeamsConnection({
					webhookUrl: data.webhookUrl,
				});
			} else if (data.type === "custom") {
				await testCustomConnection({
					endpoint: data.endpoint,
					headers: headersToRecord(data.headers),
				});
			} else if (data.type === "pushover") {
				if (
					data.priority === 2 &&
					(data.retry == null || data.expire == null)
				) {
					throw new Error(
						"Retry and expire are required for emergency priority (2)",
					);
				}
				await testPushoverConnection({
					userKey: data.userKey,
					apiToken: data.apiToken,
					priority: data.priority ?? 0,
					retry: data.priority === 2 ? data.retry : undefined,
					expire: data.priority === 2 ? data.expire : undefined,
				});
			}
			setTestResult({ ok: true, message: "The test notification was sent." });
		} catch (error) {
			setTestResult({
				ok: false,
				message: error instanceof Error ? error.message : "Unknown error",
			});
		}
	};

	const isTesting =
		isLoadingSlack ||
		isLoadingTelegram ||
		isLoadingDiscord ||
		isLoadingEmail ||
		isLoadingResend ||
		isLoadingGotify ||
		isLoadingNtfy ||
		isLoadingMattermost ||
		isLoadingLark ||
		isLoadingTeams ||
		isLoadingCustom ||
		isLoadingPushover;

	const submit = () => {
		setTestResult(null);
		void form.handleSubmit(onSubmit)();
	};

	const mutationError = activeMutation[type as NotificationType]?.error;
	const toAddressesError = (
		form.formState.errors as {
			toAddresses?: { message?: string; root?: { message?: string } };
		}
	).toAddresses;

	const recipients = (
		<FormField
			label="To addresses"
			errorText={toAddressesError?.root?.message ?? toAddressesError?.message}
		>
			<SpaceBetween size="xs">
				{fields.map((field, index) => (
					<div key={field.id} className="flex items-start gap-2">
						<div className="min-w-0 flex-1">
							<RhfInput
								control={form.control}
								name={`toAddresses.${index}`}
								placeholder="email@example.com"
							/>
						</div>
						<Button formAction="none" onClick={() => remove(index)}>
							Remove
						</Button>
					</div>
				))}
				<Button
					formAction="none"
					iconName="add-plus"
					onClick={() => append("")}
				>
					Add address
				</Button>
			</SpaceBetween>
		</FormField>
	);

	return (
		<>
			{(open === undefined || children) && (
				<Trigger onOpen={() => setVisible(true)}>
					{children ??
						(notificationId ? (
							<Button
								iconName="edit"
								variant="icon"
								ariaLabel="Edit notification"
							/>
						) : (
							<Button iconName="add-plus">Add notification</Button>
						))}
				</Trigger>
			)}
			<Modal
				visible={visible}
				size="large"
				onDismiss={() => setVisible(false)}
				header={
					<Header
						description={
							notificationId
								? "Update where and when openhost sends notifications."
								: "Choose a provider and the events that send a notification."
						}
					>
						{notificationId ? "Edit notification" : "Add notification"}
					</Header>
				}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel={notificationId ? "Save changes" : "Create"}
						onPrimary={submit}
						loading={form.formState.isSubmitting}
						extra={
							<Button loading={isTesting} onClick={() => void runTest()}>
								Send test notification
							</Button>
						}
					/>
				}
			>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						submit();
					}}
				>
					<SpaceBetween size="l">
						{mutationError && (
							<Alert
								type="error"
								header={
									notificationId
										? "Couldn't update the notification"
										: "Couldn't create the notification"
								}
							>
								{mutationError.message}
							</Alert>
						)}
						{testResult && (
							<Alert
								type={testResult.ok ? "success" : "error"}
								header={
									testResult.ok
										? "Connection succeeded"
										: "Couldn't test the provider"
								}
								dismissible
								onDismiss={() => setTestResult(null)}
							>
								{testResult.message}
							</Alert>
						)}

						<Controller
							control={form.control}
							name="type"
							render={({ field, fieldState }) => (
								<FormField
									label="Provider"
									errorText={fieldState.error?.message}
									stretch
								>
									<Tiles
										value={field.value}
										onChange={({ detail }) => {
											setTestResult(null);
											field.onChange(detail.value);
										}}
										columns={4}
										items={Object.entries(notificationsMap).map(
											([key, value]) => ({
												value: key,
												label: value.label,
												image: value.icon,
											}),
										)}
									/>
								</FormField>
							)}
						/>

						<Header variant="h3">Settings</Header>
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="Name"
						/>

						{type === "slack" && (
							<>
								<RhfInput
									control={form.control}
									name="webhookUrl"
									label="Webhook URL"
									placeholder="https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXXXXXX"
								/>
								<RhfInput
									control={form.control}
									name="channel"
									label="Channel"
									placeholder="Channel"
								/>
							</>
						)}

						{type === "telegram" && (
							<>
								<RhfInput
									control={form.control}
									name="botToken"
									label="Bot token"
									placeholder="6660491268:AAFMGmajZOVewpMNZCgJr5H7cpXpoZPgvXw"
								/>
								<RhfInput
									control={form.control}
									name="chatId"
									label="Chat ID"
									placeholder="431231869"
								/>
								<RhfInput
									control={form.control}
									name="messageThreadId"
									label="Message thread ID"
									optional
									description="Send notifications to a specific topic in a group."
									placeholder="11"
								/>
							</>
						)}

						{type === "discord" && (
							<>
								<RhfInput
									control={form.control}
									name="webhookUrl"
									label="Webhook URL"
									placeholder="https://discord.com/api/webhooks/123456789/ABCDEFGHIJKLMNOPQRSTUVWXYZ"
								/>
								<RhfToggle
									control={form.control}
									name="decoration"
									label="Decoration"
									description="Decorate the notification with emojis."
								/>
							</>
						)}

						{type === "email" && (
							<>
								<ColumnLayout columns={2}>
									<RhfInput
										control={form.control}
										name="smtpServer"
										label="SMTP server"
										placeholder="smtp.gmail.com"
									/>
									<RhfNumber
										control={form.control}
										name="smtpPort"
										label="SMTP port"
										placeholder="587"
										parse={(value) => {
											if (value === "") return undefined;
											const port = Number.parseInt(value, 10);
											return port > 0 && port < 65536 ? port : KEEP;
										}}
									/>
									<RhfInput
										control={form.control}
										name="username"
										label="Username"
										placeholder="username"
									/>
									<RhfInput
										control={form.control}
										name="password"
										label="Password"
										type="password"
										placeholder="******************"
									/>
								</ColumnLayout>
								<RhfInput
									control={form.control}
									name="fromAddress"
									label="From address"
									placeholder="from@example.com"
								/>
								{recipients}
							</>
						)}

						{type === "resend" && (
							<>
								<RhfInput
									control={form.control}
									name="apiKey"
									label="API key"
									type="password"
									placeholder="re_********"
								/>
								<RhfInput
									control={form.control}
									name="fromAddress"
									label="From address"
									placeholder="from@example.com"
								/>
								{recipients}
							</>
						)}

						{type === "gotify" && (
							<>
								<RhfInput
									control={form.control}
									name="serverUrl"
									label="Server URL"
									placeholder="https://gotify.example.com"
								/>
								<RhfInput
									control={form.control}
									name="appToken"
									label="App token"
									placeholder="AzxcvbnmKjhgfdsa..."
								/>
								<RhfNumber
									control={form.control}
									name="priority"
									label="Priority"
									description="Message priority (1-10, default: 5)."
									placeholder="5"
									parse={(value) => {
										const priority = Number.parseInt(value, 10);
										return priority > 0 && priority < 10 ? priority : KEEP;
									}}
								/>
								<RhfToggle
									control={form.control}
									name="decoration"
									label="Decoration"
									description="Decorate the notification with emojis."
								/>
							</>
						)}

						{type === "ntfy" && (
							<>
								<RhfInput
									control={form.control}
									name="serverUrl"
									label="Server URL"
									placeholder="https://ntfy.sh"
								/>
								<RhfInput
									control={form.control}
									name="topic"
									label="Topic"
									placeholder="deployments"
								/>
								<RhfInput
									control={form.control}
									name="accessToken"
									label="Access token"
									optional
									description="Leave blank for public topics."
									placeholder="AzxcvbnmKjhgfdsa..."
								/>
								<RhfNumber
									control={form.control}
									name="priority"
									label="Priority"
									description="Message priority (1-5, default: 3)."
									placeholder="3"
									parse={(value) => {
										const priority = Number.parseInt(value, 10);
										return priority > 0 && priority <= 5 ? priority : KEEP;
									}}
								/>
							</>
						)}

						{type === "mattermost" && (
							<>
								<RhfInput
									control={form.control}
									name="webhookUrl"
									label="Webhook URL"
									placeholder="https://your-mattermost.com/hooks/xxx-generatedkey-xxx"
								/>
								<RhfInput
									control={form.control}
									name="channel"
									label="Channel"
									optional
									description="Channel to post to (without #)."
									placeholder="deployments"
								/>
								<RhfInput
									control={form.control}
									name="username"
									label="Username"
									optional
									description="Display name for the webhook."
									placeholder="openhost"
								/>
							</>
						)}

						{type === "custom" && (
							<>
								<RhfInput
									control={form.control}
									name="endpoint"
									label="Webhook URL"
									description="The URL where POST requests are sent with the notification data."
									placeholder="https://api.example.com/webhook"
								/>
								<FormField
									label={
										<span>
											Headers <i>- optional</i>
										</span>
									}
									description="Custom headers for the POST request, such as Authorization or Content-Type."
									stretch
								>
									<SpaceBetween size="xs">
										{headerFields.map((field, index) => (
											<div key={field.id} className="flex items-start gap-2">
												<div className="min-w-0 flex-1">
													<RhfInput
														control={form.control}
														name={`headers.${index}.key` as never}
														placeholder="Key"
													/>
												</div>
												<div className="min-w-0 flex-[2]">
													<RhfInput
														control={form.control}
														name={`headers.${index}.value` as never}
														placeholder="Value"
													/>
												</div>
												<Button
													formAction="none"
													variant="icon"
													iconName="remove"
													ariaLabel="Remove header"
													onClick={() => removeHeader(index)}
												/>
											</div>
										))}
										<Button
											formAction="none"
											iconName="add-plus"
											onClick={() => appendHeader({ key: "", value: "" })}
										>
											Add header
										</Button>
									</SpaceBetween>
								</FormField>
							</>
						)}

						{type === "lark" && (
							<RhfInput
								control={form.control}
								name="webhookUrl"
								label="Webhook URL"
								placeholder="https://open.larksuite.com/open-apis/bot/v2/hook/xxxxxxxxxxxxxxxxxxxxxxxx"
							/>
						)}

						{type === "teams" && (
							<RhfInput
								control={form.control}
								name="webhookUrl"
								label="Webhook URL"
								description="The incoming webhook URL of a Teams channel. Add an incoming webhook in the channel settings to get it."
								placeholder="https://xxx.webhook.office.com/webhookb2/..."
							/>
						)}

						{type === "pushover" && (
							<>
								<RhfInput
									control={form.control}
									name="userKey"
									label="User key"
									placeholder="ub3de9kl2q..."
								/>
								<RhfInput
									control={form.control}
									name="apiToken"
									label="API token"
									placeholder="a3d9k2q7m4..."
								/>
								<RhfNumber
									control={form.control}
									name="priority"
									label="Priority"
									description="Message priority (-2 to 2, default: 0, emergency: 2)."
									placeholder="0"
									parse={(value) => {
										if (value === "" || value === "-") return 0;
										const priority = Number.parseInt(value, 10);
										return !Number.isNaN(priority) &&
											priority >= -2 &&
											priority <= 2
											? priority
											: KEEP;
									}}
								/>
								{priority === 2 && (
									<ColumnLayout columns={2}>
										<RhfNumber
											control={form.control}
											name="retry"
											label="Retry (seconds)"
											description="How often to retry. Minimum 30 seconds."
											placeholder="30"
											parse={(value) => {
												if (value === "") return undefined;
												const retry = Number.parseInt(value, 10);
												return Number.isNaN(retry) ? KEEP : retry;
											}}
										/>
										<RhfNumber
											control={form.control}
											name="expire"
											label="Expire (seconds)"
											description="How long to keep retrying (max 10800 seconds / 3 hours)."
											placeholder="3600"
											parse={(value) => {
												if (value === "") return undefined;
												const expire = Number.parseInt(value, 10);
												return Number.isNaN(expire) ? KEEP : expire;
											}}
										/>
									</ColumnLayout>
								)}
							</>
						)}

						<Header
							variant="h3"
							description="Send a notification when these events happen."
						>
							Events
						</Header>
						<ColumnLayout columns={2}>
							<RhfToggle
								control={form.control}
								name="appDeploy"
								label="App deploy"
								description="When an app is deployed."
							/>
							<RhfToggle
								control={form.control}
								name="appBuildError"
								label="App build error"
								description="When a build fails."
							/>
							<RhfToggle
								control={form.control}
								name="databaseBackup"
								label="Database backup"
								description="When a database backup is created."
							/>
							<RhfToggle
								control={form.control}
								name="dokployBackup"
								label="openhost backup"
								description="When an openhost backup is created."
							/>
							<RhfToggle
								control={form.control}
								name="volumeBackup"
								label="Volume backup"
								description="When a volume backup is created."
							/>
							<RhfToggle
								control={form.control}
								name="dockerCleanup"
								label="Docker cleanup"
								description="When Docker cleanup runs."
							/>
							{!isCloud && (
								<RhfToggle
									control={form.control}
									name="dokployRestart"
									label="openhost restart"
									description="When openhost restarts."
								/>
							)}
							{isCloud && (
								<RhfToggle
									control={form.control}
									name="serverThreshold"
									label="Server threshold"
									description="When a server reaches its resource threshold."
								/>
							)}
						</ColumnLayout>
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};

const KEEP = Symbol("keep");

/**
 * A number field whose `parse` decides what each keystroke stores; returning
 * KEEP ignores it, so out-of-range values never reach the form.
 */
const RhfNumber = <T extends FieldValues>({
	control,
	name,
	label,
	description,
	placeholder,
	parse,
}: {
	control: Control<T>;
	name: FieldPath<T>;
	label: ReactNode;
	description?: ReactNode;
	placeholder?: string;
	parse: (value: string) => number | undefined | typeof KEEP;
}) => (
	<Controller
		control={control}
		name={name}
		render={({ field, fieldState }) => (
			<FormField
				label={label}
				description={description}
				errorText={fieldState.error?.message}
			>
				<Input
					type="number"
					inputMode="numeric"
					value={field.value == null ? "" : String(field.value)}
					onChange={({ detail }) => {
						const next = parse(detail.value);
						if (next !== KEEP) field.onChange(next);
					}}
					onBlur={field.onBlur}
					placeholder={placeholder}
					invalid={!!fieldState.error}
				/>
			</FormField>
		)}
	/>
);
