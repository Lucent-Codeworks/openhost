import AttributeEditor from "@cloudscape-design/components/attribute-editor";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect } from "react";
import {
	type Control,
	Controller,
	type FieldPath,
	useFieldArray,
	useForm,
} from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { api } from "~/utils/api";

const CPU_STEP = 0.25;
const MEMORY_STEP_MB = 256;

const formatNumber = (value: number, decimals = 2): string =>
	Number.isInteger(value) ? String(value) : value.toFixed(decimals);

type UnitConverter = {
	toValue: (raw: string | undefined) => number;
	fromValue: (value: number) => string;
	formatDisplay: (value: number) => string;
};

const createConverter = (
	multiplier: number,
	formatDisplay: (value: number) => string,
): UnitConverter => ({
	toValue: (raw) => {
		if (!raw) return 0;
		const value = Number.parseInt(raw, 10);
		return Number.isNaN(value) ? 0 : value / multiplier;
	},
	fromValue: (value) =>
		value <= 0 ? "" : String(Math.round(value * multiplier)),
	formatDisplay,
});

const cpuConverter = createConverter(1_000_000_000, (cpu) =>
	cpu <= 0 ? "" : `${formatNumber(cpu)} CPU`,
);

const memoryConverter = createConverter(1024 * 1024, (mb) => {
	if (mb <= 0) return "";
	return mb >= 1024
		? `${formatNumber(mb / 1024)} GB`
		: `${formatNumber(mb)} MB`;
});

const ulimitSchema = z.object({
	Name: z.string().min(1, "Name is required"),
	Soft: z.number().int().min(-1, "Must be -1 or more"),
	Hard: z.number().int().min(-1, "Must be -1 or more"),
});

const addResourcesSchema = z.object({
	memoryReservation: z.string().optional(),
	cpuLimit: z.string().optional(),
	memoryLimit: z.string().optional(),
	cpuReservation: z.string().optional(),
	shmSize: z
		.string()
		.refine(
			(value) =>
				value === "" ||
				(/^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))),
			"SHM size must be a positive integer in bytes",
		)
		.optional(),
	ulimitsSwarm: z.array(ulimitSchema).optional(),
});

const ULIMIT_PRESETS = [
	{ value: "nofile", label: "nofile (Open Files)" },
	{ value: "nproc", label: "nproc (Processes)" },
	{ value: "memlock", label: "memlock (Locked Memory)" },
	{ value: "stack", label: "stack (Stack Size)" },
	{ value: "core", label: "core (Core File Size)" },
	{ value: "cpu", label: "cpu (CPU Time)" },
	{ value: "data", label: "data (Data Segment)" },
	{ value: "fsize", label: "fsize (File Size)" },
	{ value: "locks", label: "locks (File Locks)" },
	{ value: "msgqueue", label: "msgqueue (Message Queues)" },
	{ value: "nice", label: "nice (Nice Priority)" },
	{ value: "rtprio", label: "rtprio (Real-time Priority)" },
	{ value: "sigpending", label: "sigpending (Pending Signals)" },
];

export type ServiceType =
	| "application"
	| "libsql"
	| "mariadb"
	| "mongo"
	| "mysql"
	| "postgres"
	| "redis";

interface Props {
	id: string;
	type: ServiceType | "application";
}

type AddResources = z.infer<typeof addResourcesSchema>;

const StepperField = ({
	control,
	name,
	label,
	description,
	placeholder,
	step,
	converter,
}: {
	control: Control<AddResources>;
	name: FieldPath<AddResources>;
	label: string;
	description: string;
	placeholder: string;
	step: number;
	converter: UnitConverter;
}) => (
	<Controller
		control={control}
		name={name}
		render={({ field, fieldState }) => {
			const raw = typeof field.value === "string" ? field.value : "";
			const numeric = converter.toValue(raw);
			return (
				<FormField
					label={label}
					description={description}
					constraintText={converter.formatDisplay(numeric) || "Not set"}
					errorText={fieldState.error?.message}
				>
					<div className="flex items-center gap-1">
						<Button
							variant="icon"
							iconName="subtract-minus"
							ariaLabel={`Decrease ${label}`}
							formAction="none"
							disabled={numeric <= 0}
							onClick={() =>
								field.onChange(converter.fromValue(Math.max(0, numeric - step)))
							}
						/>
						<div className="flex-1">
							<Input
								value={raw}
								placeholder={placeholder}
								inputMode="numeric"
								invalid={!!fieldState.error}
								onChange={({ detail }) => field.onChange(detail.value)}
							/>
						</div>
						<Button
							variant="icon"
							iconName="add-plus"
							ariaLabel={`Increase ${label}`}
							formAction="none"
							onClick={() =>
								field.onChange(converter.fromValue(numeric + step))
							}
						/>
					</div>
				</FormField>
			);
		}}
	/>
);

export const ShowResources = ({ id, type }: Props) => {
	const queryMap = {
		application: () =>
			api.application.one.useQuery({ applicationId: id }, { enabled: !!id }),
		libsql: () => api.libsql.one.useQuery({ libsqlId: id }, { enabled: !!id }),
		mariadb: () =>
			api.mariadb.one.useQuery({ mariadbId: id }, { enabled: !!id }),
		mongo: () => api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id }),
		mysql: () => api.mysql.one.useQuery({ mysqlId: id }, { enabled: !!id }),
		postgres: () =>
			api.postgres.one.useQuery({ postgresId: id }, { enabled: !!id }),
		redis: () => api.redis.one.useQuery({ redisId: id }, { enabled: !!id }),
	};
	const { data, refetch } = queryMap[type]
		? queryMap[type]()
		: api.mongo.one.useQuery({ mongoId: id }, { enabled: !!id });

	const mutationMap = {
		application: () => api.application.update.useMutation(),
		libsql: () => api.libsql.update.useMutation(),
		mariadb: () => api.mariadb.update.useMutation(),
		mongo: () => api.mongo.update.useMutation(),
		mysql: () => api.mysql.update.useMutation(),
		postgres: () => api.postgres.update.useMutation(),
		redis: () => api.redis.update.useMutation(),
	};

	const { mutateAsync, isPending } = mutationMap[type]
		? mutationMap[type]()
		: api.mongo.update.useMutation();

	const form = useForm<AddResources>({
		defaultValues: {
			cpuLimit: "",
			cpuReservation: "",
			memoryLimit: "",
			memoryReservation: "",
			shmSize: "",
			ulimitsSwarm: [],
		},
		resolver: zodResolver(addResourcesSchema),
	});

	const { fields, append, remove } = useFieldArray({
		control: form.control,
		name: "ulimitsSwarm",
	});

	useEffect(() => {
		if (data) {
			form.reset({
				cpuLimit: data?.cpuLimit || undefined,
				cpuReservation: data?.cpuReservation || undefined,
				memoryLimit: data?.memoryLimit || undefined,
				memoryReservation: data?.memoryReservation || undefined,
				shmSize: "shmSize" in data ? data.shmSize || undefined : undefined,
				ulimitsSwarm: (data as any)?.ulimitsSwarm || [],
			});
		}
	}, [data, form, form.reset]);

	const onSubmit = form.handleSubmit(async (formData) => {
		await mutateAsync({
			applicationId: id || "",
			libsqlId: id || "",
			mariadbId: id || "",
			mongoId: id || "",
			mysqlId: id || "",
			postgresId: id || "",
			redisId: id || "",
			cpuLimit: formData.cpuLimit || null,
			cpuReservation: formData.cpuReservation || null,
			memoryLimit: formData.memoryLimit || null,
			memoryReservation: formData.memoryReservation || null,
			shmSize: formData.shmSize || null,
			ulimitsSwarm:
				formData.ulimitsSwarm && formData.ulimitsSwarm.length > 0
					? formData.ulimitsSwarm
					: null,
		})
			.then(async () => {
				notify("success", {
					header: "Resources updated",
					content: "Redeploy to apply them.",
				});
				await refetch();
			})
			.catch(() => {
				notify("error", { header: "Error updating the resources" });
			});
	});

	const ulimitOptions = ULIMIT_PRESETS.map((p) => ({
		label: p.label,
		value: p.value,
	}));
	const ulimitErrors = form.formState.errors.ulimitsSwarm;

	return (
		<Container
			header={
				<Header
					variant="h2"
					description="Limit or reserve CPU and memory for this service. Redeploy to apply changes."
					actions={
						<Button
							variant="primary"
							loading={isPending}
							onClick={() => onSubmit()}
						>
							Save
						</Button>
					}
				>
					Resources
				</Header>
			}
		>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					onSubmit();
				}}
			>
				<SpaceBetween size="l">
					<ColumnLayout columns={2}>
						<StepperField
							control={form.control}
							name="memoryLimit"
							label="Memory limit"
							description="Hard limit in bytes. The steppers move by 256 MB."
							placeholder="1073741824"
							step={MEMORY_STEP_MB}
							converter={memoryConverter}
						/>
						<StepperField
							control={form.control}
							name="memoryReservation"
							label="Memory reservation"
							description="Soft limit in bytes. The steppers move by 256 MB."
							placeholder="268435456"
							step={MEMORY_STEP_MB}
							converter={memoryConverter}
						/>
						<StepperField
							control={form.control}
							name="cpuLimit"
							label="CPU limit"
							description="In billionths of a CPU: 2 CPUs is 2000000000. The steppers move by 0.25."
							placeholder="2000000000"
							step={CPU_STEP}
							converter={cpuConverter}
						/>
						<StepperField
							control={form.control}
							name="cpuReservation"
							label="CPU reservation"
							description="In billionths of a CPU: 1 CPU is 1000000000. The steppers move by 0.25."
							placeholder="1000000000"
							step={CPU_STEP}
							converter={cpuConverter}
						/>
						<StepperField
							control={form.control}
							name="shmSize"
							label="Shared memory (/dev/shm)"
							description="In bytes. Docker's default is 64 MB."
							placeholder="67108864"
							step={MEMORY_STEP_MB}
							converter={memoryConverter}
						/>
					</ColumnLayout>
					<FormField
						label="Ulimits"
						description="Per-container limits. The soft limit is a warning threshold, the hard limit the maximum. Use -1 for unlimited."
						stretch
					>
						<AttributeEditor
							items={fields}
							addButtonText="Add ulimit"
							removeButtonText="Remove"
							onAddButtonClick={() =>
								append({ Name: "nofile", Soft: 65535, Hard: 65535 })
							}
							onRemoveButtonClick={({ detail }) => remove(detail.itemIndex)}
							empty={<Box color="text-body-secondary">No ulimits.</Box>}
							definition={[
								{
									label: "Type",
									control: (_, index) => (
										<Controller
											control={form.control}
											name={`ulimitsSwarm.${index}.Name`}
											render={({ field }) => (
												<Select
													selectedOption={
														ulimitOptions.find(
															(o) => o.value === field.value,
														) ?? null
													}
													options={ulimitOptions}
													onChange={({ detail }) =>
														field.onChange(detail.selectedOption.value)
													}
												/>
											)}
										/>
									),
								},
								...(["Soft", "Hard"] as const).map((key) => ({
									label: `${key} limit`,
									errorText: (_: unknown, index: number) =>
										ulimitErrors?.[index]?.[key]?.message,
									control: (_: unknown, index: number) => (
										<Controller
											control={form.control}
											name={`ulimitsSwarm.${index}.${key}`}
											render={({ field }) => (
												<Input
													type="number"
													value={
														typeof field.value === "number"
															? String(field.value)
															: ""
													}
													onChange={({ detail }) =>
														field.onChange(
															detail.value === ""
																? undefined
																: Number(detail.value),
														)
													}
												/>
											)}
										/>
									),
								})),
							]}
						/>
					</FormField>
				</SpaceBetween>
			</form>
		</Container>
	);
};
