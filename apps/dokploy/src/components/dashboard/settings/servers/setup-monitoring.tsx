import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { notify } from "~/components/console/notify";
import { RhfInput, RhfMultiselect } from "~/components/kit/rhf";
import { AlertBlock } from "~/components/shared/alert-block";
import { api } from "~/utils/api";
import { useUrl } from "~/utils/hooks/use-url";
import { extractServices } from "../users/add-permissions";

interface Props {
	serverId?: string;
}

const Schema = z.object({
	metricsConfig: z.object({
		server: z.object({
			refreshRate: z.number().min(2, {
				message: "Server Refresh Rate is required",
			}),
			port: z.number().min(1, {
				message: "Port is required",
			}),
			token: z.string(),
			urlCallback: z.string(),
			retentionDays: z.number().min(1, {
				message: "Retention days must be at least 1",
			}),
			thresholds: z.object({
				cpu: z.number().min(0),
				memory: z.number().min(0),
			}),
			cronJob: z.string().min(1, {
				message: "Cron Job is required",
			}),
		}),
		containers: z.object({
			refreshRate: z.number().min(2, {
				message: "Container Refresh Rate is required",
			}),
			services: z.object({
				include: z.array(z.string()).optional(),
				exclude: z.array(z.string()).optional(),
			}),
		}),
	}),
});

type Schema = z.infer<typeof Schema>;

export const SetupMonitoring = ({ serverId }: Props) => {
	const { data: serverData } = serverId
		? api.server.one.useQuery(
				{
					serverId: serverId || "",
				},
				{
					enabled: !!serverId,
				},
			)
		: { data: null };

	const { data: webServerSettings } =
		api.settings.getWebServerSettings.useQuery(undefined, {
			enabled: !serverId,
		});

	const data = serverId ? serverData : webServerSettings;

	const url = useUrl();

	const { data: projects } = api.project.allForPermissions.useQuery();

	const extractServicesFromProjects = () => {
		if (!projects) return [];

		const allServices = projects.flatMap((project) => {
			const services = project.environments.flatMap((env) =>
				extractServices(env),
			);
			return serverId
				? services
						.filter((service) => service.serverId === serverId)
						.map((service) => service.appName)
				: services.map((service) => service.appName);
		});

		return [...new Set(allServices)];
	};

	const services = extractServicesFromProjects();

	const form = useForm<Schema>({
		resolver: zodResolver(Schema),
		defaultValues: {
			metricsConfig: {
				server: {
					refreshRate: 20,
					port: 4500,
					token: "",
					urlCallback: `${url}/api/trpc/notification.receiveNotification`,
					retentionDays: 7,
					thresholds: {
						cpu: 0,
						memory: 0,
					},
					cronJob: "",
				},
				containers: {
					refreshRate: 20,
					services: {
						include: [],
						exclude: [],
					},
				},
			},
		},
	});

	useEffect(() => {
		if (data) {
			form.reset({
				metricsConfig: {
					server: {
						refreshRate: data?.metricsConfig?.server?.refreshRate,
						port: data?.metricsConfig?.server?.port,
						token: data?.metricsConfig?.server?.token || generateToken(),
						urlCallback:
							data?.metricsConfig?.server?.urlCallback ||
							`${url}/api/trpc/notification.receiveNotification`,
						retentionDays: data?.metricsConfig?.server?.retentionDays || 5,
						thresholds: {
							cpu: data?.metricsConfig?.server?.thresholds?.cpu,
							memory: data?.metricsConfig?.server?.thresholds?.memory,
						},
						cronJob: data?.metricsConfig?.server?.cronJob || "0 0 * * *",
					},
					containers: {
						refreshRate: data?.metricsConfig?.containers?.refreshRate,
						services: {
							include: data?.metricsConfig?.containers?.services?.include,
							exclude: data?.metricsConfig?.containers?.services?.exclude,
						},
					},
				},
			});
		}
	}, [data, url]);

	const [showToken, setShowToken] = useState(false);

	const include = form.watch("metricsConfig.containers.services.include") ?? [];
	const exclude = form.watch("metricsConfig.containers.services.exclude") ?? [];
	const toOptions = (values: string[]) =>
		[...new Set(values)].map((value) => ({ value, label: value }));
	const includeOptions = toOptions(
		[...services, ...include].filter((s) => !exclude.includes(s)),
	);
	const excludeOptions = toOptions(
		["*", ...services, ...exclude].filter((s) => !include.includes(s)),
	);

	const { mutateAsync } = serverId
		? api.server.setupMonitoring.useMutation()
		: api.admin.setupMonitoring.useMutation();

	const generateToken = () => {
		const array = new Uint8Array(64);
		crypto.getRandomValues(array);
		return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join(
			"",
		);
	};

	const onSubmit = async (values: Schema) => {
		await mutateAsync({
			serverId: serverId || "",
			metricsConfig: values.metricsConfig,
		})
			.then(() => {
				notify("success", { header: "Monitoring settings saved" });
			})
			.catch(() => {
				notify("error", { header: "Couldn't save monitoring settings" });
			});
	};

	const c = form.control;

	return (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				form.handleSubmit(onSubmit)();
			}}
		>
			<Form
				actions={
					<Button
						variant="primary"
						formAction="submit"
						loading={form.formState.isSubmitting}
					>
						Save changes
					</Button>
				}
			>
				<SpaceBetween size="l">
					<AlertBlock type="info">
						Lower refresh rates raise CPU and memory usage. 30 to 60 seconds is
						a good balance.
					</AlertBlock>
					<Container
						header={
							<Header
								variant="h3"
								description="How often metrics are collected and how long they are kept."
							>
								Collection
							</Header>
						}
					>
						<ColumnLayout columns={2}>
							<RhfInput
								control={c}
								name="metricsConfig.server.refreshRate"
								type="number"
								label="Server refresh rate (seconds)"
								placeholder="20"
							/>
							<RhfInput
								control={c}
								name="metricsConfig.containers.refreshRate"
								type="number"
								label="Container refresh rate (seconds)"
								placeholder="20"
							/>
							<RhfInput
								control={c}
								name="metricsConfig.server.retentionDays"
								type="number"
								label="Retention (days)"
								description="Days to keep server metrics."
							/>
							<RhfInput
								control={c}
								name="metricsConfig.server.cronJob"
								label="Cleanup schedule"
								description="Cron expression for pruning old metrics."
								placeholder="0 0 * * *"
							/>
							<RhfInput
								control={c}
								name="metricsConfig.server.port"
								type="number"
								label="Metrics server port"
								placeholder="4500"
							/>
						</ColumnLayout>
					</Container>
					<Container
						header={
							<Header
								variant="h3"
								description="Choose which containers report metrics. Use * in Exclude to skip every service you didn't include."
							>
								Services
							</Header>
						}
					>
						<ColumnLayout columns={2}>
							<RhfMultiselect
								control={c}
								name="metricsConfig.containers.services.include"
								label="Include"
								description="Services to monitor."
								placeholder="Choose services"
								options={includeOptions}
							/>
							<RhfMultiselect
								control={c}
								name="metricsConfig.containers.services.exclude"
								label="Exclude"
								description="Services to skip."
								placeholder="Choose services"
								options={excludeOptions}
							/>
						</ColumnLayout>
					</Container>
					<Container
						header={
							<Header
								variant="h3"
								description="Send a notification when usage crosses these limits. 0 turns an alert off."
							>
								Alerts
							</Header>
						}
					>
						<ColumnLayout columns={2}>
							<RhfInput
								control={c}
								name="metricsConfig.server.thresholds.cpu"
								type="number"
								label="CPU threshold (%)"
							/>
							<RhfInput
								control={c}
								name="metricsConfig.server.thresholds.memory"
								type="number"
								label="Memory threshold (%)"
							/>
						</ColumnLayout>
					</Container>
					<Container header={<Header variant="h3">Authentication</Header>}>
						<SpaceBetween size="l">
							<RhfInput
								control={c}
								name="metricsConfig.server.token"
								type={showToken ? "text" : "password"}
								label="Metrics token"
								description="Authenticates requests to the metrics server."
								secondaryControl={
									<SpaceBetween direction="horizontal" size="xs">
										<Button
											formAction="none"
											iconName={showToken ? "lock-private" : "unlocked"}
											onClick={() => setShowToken(!showToken)}
										>
											{showToken ? "Hide" : "Show"}
										</Button>
										<Button
											formAction="none"
											iconName="refresh"
											onClick={() => {
												form.setValue(
													"metricsConfig.server.token",
													generateToken(),
												);
												notify("success", { header: "New token generated" });
											}}
										>
											Regenerate
										</Button>
									</SpaceBetween>
								}
							/>
							<RhfInput
								control={c}
								name="metricsConfig.server.urlCallback"
								label="Callback URL"
								description="Where threshold notifications are sent."
								placeholder="https://your-callback-url.com"
							/>
						</SpaceBetween>
					</Container>
				</SpaceBetween>
			</Form>
		</form>
	);
};
