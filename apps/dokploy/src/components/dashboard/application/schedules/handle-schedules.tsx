import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { type ReactNode, useEffect, useState } from "react";
import { type Control, Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { ModalFooter } from "~/components/kit/modal-footer";
import { RhfInput, RhfSelect, RhfToggle } from "~/components/kit/rhf";
import { RhfSchedule } from "~/components/kit/rhf-schedule";
import { Trigger } from "~/components/kit/trigger";
import { CodeEditor } from "~/components/shared/code-editor";
import { ComposeServiceField } from "~/components/shared/compose-service-field";
import { api } from "~/utils/api";
import { TIMEZONES } from "./timezones";

export { commonCronExpressions } from "~/components/kit/rhf-schedule";

const formSchema = z
	.object({
		name: z.string().min(1, "Name is required"),
		description: z.string().optional(),
		cronExpression: z.string().min(1, "Cron expression is required"),
		shellType: z.enum(["bash", "sh"]),
		command: z.string(),
		enabled: z.boolean(),
		serviceName: z.string(),
		scheduleType: z.enum([
			"application",
			"compose",
			"server",
			"dokploy-server",
		]),
		script: z.string(),
		timezone: z.string().optional(),
	})
	.superRefine((data, ctx) => {
		if (data.scheduleType === "compose" && !data.serviceName) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Service name is required",
				path: ["serviceName"],
			});
		}

		if (
			(data.scheduleType === "dokploy-server" ||
				data.scheduleType === "server") &&
			!data.script
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Script is required",
				path: ["script"],
			});
		}

		if (
			(data.scheduleType === "application" ||
				data.scheduleType === "compose") &&
			!data.command
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Command is required",
				path: ["command"],
			});
		}
	});

type FormValues = z.infer<typeof formSchema>;

interface Props {
	id?: string;
	scheduleId?: string;
	scheduleType?: "application" | "compose" | "server" | "dokploy-server";
	/** Replaces the default button, e.g. with a menu item. */
	children?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export const ScheduleFormField = ({
	name,
	formControl,
}: {
	name: string;
	formControl: Control<any>;
}) => <RhfSchedule control={formControl} name={name} />;

const TIMEZONE_OPTIONS = Object.entries(TIMEZONES).map(([region, zones]) => ({
	label: region,
	options: zones.map((tz) => ({
		label: tz.value,
		value: tz.value,
		description: tz.label === tz.value ? undefined : tz.label,
	})),
}));

export const HandleSchedules = ({
	id,
	scheduleId,
	scheduleType,
	children,
	open,
	onOpenChange,
}: Props) => {
	const [ownOpen, setOwnOpen] = useState(false);
	const visible = open ?? ownOpen;
	const setVisible = (next: boolean) => {
		setOwnOpen(next);
		onOpenChange?.(next);
	};
	const utils = api.useUtils();
	const defaults: FormValues = {
		name: "",
		description: "",
		cronExpression: "",
		shellType: "bash",
		command: "",
		enabled: true,
		serviceName: "",
		scheduleType: scheduleType || "application",
		script: "",
		timezone: undefined,
	};
	const form = useForm<FormValues>({
		resolver: standardSchemaResolver(formSchema),
		defaultValues: defaults,
	});
	const scheduleTypeForm = useWatch({
		control: form.control,
		name: "scheduleType",
	});

	const { data: schedule } = api.schedule.one.useQuery(
		{ scheduleId: scheduleId || "" },
		{ enabled: !!scheduleId && visible },
	);

	useEffect(() => {
		if (!visible) return;
		if (scheduleId && schedule)
			form.reset({
				name: schedule.name,
				description: schedule.description || "",
				cronExpression: schedule.cronExpression,
				shellType: schedule.shellType,
				command: schedule.command,
				enabled: schedule.enabled,
				serviceName: schedule.serviceName || "",
				scheduleType: schedule.scheduleType,
				script: schedule.script || "",
				timezone: schedule.timezone || undefined,
			});
		else if (!scheduleId) form.reset(defaults);
	}, [visible, schedule, scheduleId]);

	const { mutateAsync, isPending } = scheduleId
		? api.schedule.update.useMutation()
		: api.schedule.create.useMutation();

	const onSubmit = form.handleSubmit(async (values) => {
		if (!id && !scheduleId) return;
		await mutateAsync({
			...values,
			scheduleId: scheduleId || "",
			...(scheduleType === "application" && { applicationId: id || "" }),
			...(scheduleType === "compose" && { composeId: id || "" }),
			...(scheduleType === "server" && { serverId: id || "" }),
			...(scheduleType === "dokploy-server" && { userId: id || "" }),
		})
			.then(() => {
				notify("success", {
					header: scheduleId ? "Schedule updated" : "Schedule created",
				});
				utils.schedule.list.invalidate({ id, scheduleType });
				setVisible(false);
			})
			.catch((error) =>
				notify("error", {
					header: "Error saving the schedule",
					content: error instanceof Error ? error.message : undefined,
				}),
			);
	});

	const runsInContainer =
		scheduleTypeForm === "application" || scheduleTypeForm === "compose";

	return (
		<>
			{children ? (
				<Trigger onOpen={() => setVisible(true)}>{children}</Trigger>
			) : (
				open === undefined && (
					<Button onClick={() => setVisible(true)}>
						{scheduleId ? "Edit" : "Add schedule"}
					</Button>
				)
			)}
			<Modal
				visible={visible}
				onDismiss={() => setVisible(false)}
				size={runsInContainer ? "medium" : "large"}
				header={scheduleId ? "Edit schedule" : "Add schedule"}
				footer={
					<ModalFooter
						onCancel={() => setVisible(false)}
						primaryLabel={scheduleId ? "Save" : "Create"}
						onPrimary={onSubmit}
						loading={isPending}
					/>
				}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						onSubmit();
					}}
				>
					<SpaceBetween size="m">
						{scheduleTypeForm === "compose" && (
							<ComposeServiceField
								control={form.control}
								name="serviceName"
								composeId={id || ""}
								enabled={visible}
							/>
						)}
						<RhfInput
							control={form.control}
							name="name"
							label="Name"
							placeholder="Nightly cleanup"
						/>
						<RhfInput
							control={form.control}
							name="description"
							label="Description"
							optional
						/>
						<RhfSchedule control={form.control} name="cronExpression" />
						<Controller
							control={form.control}
							name="timezone"
							render={({ field }) => (
								<FormField
									label={
										<span>
											Timezone <i>- optional</i>
										</span>
									}
									description="The schedule runs in UTC unless you pick a timezone."
								>
									<Select
										selectedOption={
											field.value
												? { label: field.value, value: field.value }
												: null
										}
										options={TIMEZONE_OPTIONS}
										filteringType="auto"
										filteringPlaceholder="Find a timezone"
										placeholder="UTC"
										onChange={({ detail }) =>
											field.onChange(detail.selectedOption.value)
										}
									/>
								</FormField>
							)}
						/>
						{runsInContainer && (
							<>
								<RhfSelect
									control={form.control}
									name="shellType"
									label="Shell"
									options={[
										{ label: "Bash", value: "bash" },
										{ label: "sh", value: "sh" },
									]}
								/>
								<RhfInput
									control={form.control}
									name="command"
									label="Command"
									description="Runs inside the container."
									placeholder="npm run cleanup"
								/>
							</>
						)}
						{!runsInContainer && (
							<Controller
								control={form.control}
								name="script"
								render={({ field, fieldState }) => (
									<FormField
										label="Script"
										errorText={fieldState.error?.message}
										stretch
									>
										<CodeEditor
											language="shell"
											placeholder={
												'# This is a comment\necho "Hello, world!"\n'
											}
											className="h-96 font-mono"
											value={field.value ?? ""}
											onChange={field.onChange}
										/>
									</FormField>
								)}
							/>
						)}
						<RhfToggle control={form.control} name="enabled" label="Enabled" />
					</SpaceBetween>
				</form>
			</Modal>
		</>
	);
};
